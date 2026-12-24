//! Edit sites on a fixture game (doc 25 Part B): every way a value is written, and an edit that
//! changes only the literal and can be undone to the exact text.

use daichi_index::Lang;
use daichi_index::sites::{self, Change, Numbers};
use daichi_project::EnginePack;
use daichi_project::code_rules::CodeRules;
use serde_json::{Value, json};

const LEVEL: &str = include_str!("fixtures/authoring/src/scenes/Level.ts");

fn rules() -> CodeRules {
    EnginePack::known("phaser").unwrap().rules.clone()
}

fn change(prop: &str, value: Value) -> Change {
    Change {
        prop: prop.into(),
        value,
    }
}

/// `line:col` of `needle` in the fixture, as a stack frame would report it.
fn at(needle: &str) -> (u32, u32) {
    for (i, line) in LEVEL.lines().enumerate() {
        if let Some(c) = line.find(needle) {
            return (u32::try_from(i + 1).unwrap(), u32::try_from(c + 1).unwrap());
        }
    }
    panic!("{needle} not in the fixture");
}

#[test]
fn a_drag_rewrites_only_the_literals_and_undoes_exactly() {
    let (line, col) = at("image(640");
    let out = sites::edit(
        &rules(),
        Lang::TypeScript,
        LEVEL,
        line,
        col,
        &[change("x", json!(700)), change("y", json!(300))],
        &sites::Values::new(),
    )
    .unwrap();
    assert_eq!(out.written, vec!["x", "y"]);
    // Exactly one line changed, and only the two numbers in it.
    let changed: Vec<_> = LEVEL
        .lines()
        .zip(out.text.lines())
        .filter(|(a, b)| a != b)
        .collect();
    assert_eq!(
        changed,
        vec![(
            r#"    const dino = this.add.image(640, 288, "dino").setScale(2);"#,
            r#"    const dino = this.add.image(700, 300, "dino").setScale(2);"#
        )]
    );
    // Undo writes the step's `before` text back: byte for byte the original.
    let back = sites::edit(
        &rules(),
        Lang::TypeScript,
        &out.text,
        line,
        col,
        &[change("x", json!(640)), change("y", json!(288))],
        &sites::Values::new(),
    )
    .unwrap();
    assert_eq!(back.text, LEVEL);

    // A constant keeps its hex style; the loop's computed x is refused.
    let (line, col) = at("image(100");
    let coin = sites::edit(
        &rules(),
        Lang::TypeScript,
        LEVEL,
        line,
        col,
        &[change("x", json!(1)), change("y", json!(300))],
        &sites::Values::new(),
    )
    .unwrap();
    assert!(coin.text.contains("const COIN_Y = 0x12c;"));
    assert_eq!(coin.refused.len(), 1);
}

/// Every way Phaser code makes an object, and what a drag to 7 and a new scale write there.
#[test]
fn each_way_to_make_an_object_can_be_edited() {
    let edited = |line: &str, prop: &str| {
        let src = format!("function create() {{\n  {line}\n}}\n");
        let site = sites::scan(&rules(), Lang::TypeScript, &src).remove(0);
        let to = [change(prop, json!(7))];
        let out = sites::edit(
            &rules(),
            Lang::TypeScript,
            &src,
            site.line,
            site.col,
            &to,
            &sites::Values::new(),
        )
        .unwrap();
        assert_eq!(out.written, vec![prop], "{line}");
        out.text.lines().nth(1).unwrap().trim().to_owned()
    };
    for (line, x, scaled) in [
        (
            r#"this.add.image(1, 2, "a");"#,
            r#"this.add.image(7, 2, "a");"#,
            r#"this.add.image(1, 2, "a").setScale(7);"#,
        ),
        (
            r#"const hero = this.physics.add.sprite(1, 2, "a").setScale(3);"#,
            r#"const hero = this.physics.add.sprite(7, 2, "a").setScale(3);"#,
            r#"const hero = this.physics.add.sprite(1, 2, "a").setScale(7);"#,
        ),
        (
            r#"this.make.image({ x: 1, y: 2, key: "a" });"#,
            r#"this.make.image({ x: 7, y: 2, key: "a" });"#,
            r#"this.make.image({ x: 1, y: 2, key: "a" }).setScale(7);"#,
        ),
        (
            "const sun = new Phaser.GameObjects.Star(this, 1, 2, 5);",
            "const sun = new Phaser.GameObjects.Star(this, 7, 2, 5);",
            "const sun = new Phaser.GameObjects.Star(this, 1, 2, 5).setScale(7);",
        ),
        (
            r#"this.add.existing(new Image(this, 1, 2, "a"));"#,
            r#"this.add.existing(new Image(this, 7, 2, "a"));"#,
            r#"this.add.existing(new Image(this, 1, 2, "a").setScale(7));"#,
        ),
    ] {
        assert_eq!(edited(line, "x"), x);
        assert_eq!(edited(line, "scaleX"), scaled);
    }
}

/// "Make it a number" and "Make it a config" on a value the code works out.
#[test]
fn a_worked_out_value_becomes_a_number_or_a_config() {
    let src = "import { content } from \"./content-loader\";\nfunction create(w: number) {\n  this.add.image(w / 2, 2, \"a\");\n}\n";
    let site = sites::scan(&rules(), Lang::TypeScript, src).remove(0);
    let line = |to: &sites::Rewrite| {
        let out = sites::rewrite(
            &rules(),
            Lang::TypeScript,
            src,
            site.line,
            site.col,
            "x",
            to,
        )
        .unwrap();
        assert_eq!(out.was, "w / 2");
        out.text.lines().nth(2).unwrap().trim().to_owned()
    };
    assert_eq!(
        line(&sites::Rewrite::Number(json!(320))),
        r#"this.add.image(320, 2, "a");"#
    );
    assert_eq!(
        line(&sites::Rewrite::Config {
            id: "level".into(),
            path: vec!["hero".into(), "x".into()],
            from: Numbers::Content("./content-loader".into()),
        }),
        r#"this.add.image(content.config("level").hero.x, 2, "a");"#
    );
}

/// In a game without a content loader the code imports the tuning file itself, once.
#[test]
fn a_config_without_a_content_loader_is_the_files_own_numbers() {
    let config = |src: &str, path: &str, prop: &str| {
        let site = sites::scan(&rules(), Lang::TypeScript, src).remove(0);
        let to = sites::Rewrite::Config {
            id: "level-one".into(),
            path: vec!["hero".into(), path.into()],
            from: Numbers::File("../tuning/level-one.tuning.json".into()),
        };
        let (line, col) = (site.line, site.col);
        sites::rewrite(&rules(), Lang::TypeScript, src, line, col, prop, &to)
            .unwrap()
            .text
    };
    let src = "import {\n  a,\n} from \"./a\";\n\nadd.image(1, 2, \"a\");\n";
    let first = config(src, "x", "x");
    let import = "import { values as levelOneTuning } from \"../tuning/level-one.tuning.json\";\n";
    assert_eq!(
        first,
        format!(
            "import {{\n  a,\n}} from \"./a\";\n{import}\nadd.image(levelOneTuning.hero.x, 2, \"a\");\n"
        )
    );
    // A second value uses the import that is there, whatever the game calls it.
    let named = first.replace("levelOneTuning", "numbers");
    assert_eq!(
        config(&named, "y", "y"),
        named.replace("hero.x, 2", "hero.x, numbers.hero.y")
    );
    // A name the file has already isn't taken again.
    let taken = config(
        "const levelOneTuning = 1;\nadd.image(1, 2, \"a\");\n",
        "x",
        "x",
    );
    assert!(taken.starts_with("import { values as levelOneTuning2 } from"));
    assert!(taken.ends_with("add.image(levelOneTuning2.hero.x, 2, \"a\");\n"));
}

/// The same lines say how other engines' code is written (`engines/README.md`).
#[test]
fn reads_the_code_of_other_engines() {
    let pixi: CodeRules = serde_json::from_value(json!({
        "make": ["new Sprite(texture)", "Sprite.from(texture)", "addChild(made)",
                 "new Text({ text, style: { fontSize, fill: color } })"],
        "set": [".position.set(x, y = x)", ".scale.set(scaleX, scaleY = scaleX)", ".x = x", ".text = text"]
    }))
    .unwrap();
    let three: CodeRules = serde_json::from_value(json!({
        "make": ["new Mesh(_, _)", "add(made)"],
        "set": [".position.set(x, y, z)", ".position.x = x",
                ".scale.setScalar(scaleX, scaleY = scaleX, scaleZ = scaleX)"]
    }))
    .unwrap();
    let written = |rules: &CodeRules, code: &str, at: &str, prop: &str| {
        let line = code.lines().position(|l| l.contains(at)).unwrap();
        let col = code.lines().nth(line).unwrap().find(at).unwrap();
        let (line, col) = (
            u32::try_from(line).unwrap() + 1,
            u32::try_from(col).unwrap() + 1,
        );
        let to = [change(prop, json!(7))];
        let out = sites::edit(
            rules,
            Lang::TypeScript,
            code,
            line,
            col,
            &to,
            &sites::Values::new(),
        )
        .unwrap();
        let changed = code.lines().zip(out.text.lines()).find(|(a, b)| a != b);
        match changed {
            Some((_, now)) => now.trim().to_owned(),
            None => out.refused[0].1.clone(),
        }
    };

    let code = "const hero = new Sprite(texture);\nhero.position.set(1, 2);\nhero.scale.set(3);\nstage.addChild(hero);\n\
                const title = new Text({ text: \"Hi\", style: { fontSize: 20 } });\ntitle.x = 5;\n";
    let sprite = |prop| written(&pixi, code, "addChild", prop);
    assert_eq!(sprite("y"), "hero.position.set(1, 7);");
    assert_eq!(sprite("scaleY"), "hero.scale.set(7);");
    assert_eq!(sprite("texture"), "texture is computed here (texture)");
    // Pixi's calls don't give the object back, so nothing is written behind them.
    assert_eq!(sprite("angle"), "angle isn't set in this call");
    let title = |prop| written(&pixi, code, "new Text", prop);
    assert_eq!(title("x"), "title.x = 7;");
    assert_eq!(
        title("fontSize"),
        r#"const title = new Text({ text: "Hi", style: { fontSize: 7 } });"#
    );

    let code = "const crate = new THREE.Mesh(box, wood);\ncrate.position.set(1, 0.5, 2);\ncrate.position.x = 4;\nscene.add(crate);\n";
    let mesh = |prop| written(&three, code, "add(", prop);
    assert_eq!(mesh("z"), "crate.position.set(1, 0.5, 7);");
    assert_eq!(mesh("x"), "crate.position.x = 7;");
    assert_eq!(mesh("scaleX"), "scaleX isn't set in this call");
}
