//! Edit sites on a fixture game (doc 25 Part B): every way a value is written, and an edit that
//! changes only the literal and can be undone to the exact text.

use std::collections::BTreeMap;

use daichi_index::Lang;
use daichi_index::sites::{self, Change, CodeMap};
use serde_json::{Value, json};

const LEVEL: &str = include_str!("fixtures/authoring/src/scenes/Level.ts");

fn code(v: Value) -> CodeMap {
    serde_json::from_value(v).unwrap()
}

fn props() -> BTreeMap<String, CodeMap> {
    let mut p = BTreeMap::new();
    p.insert(
        "x".into(),
        code(json!({ "ctorArg": 0, "setters": [{ "name": "setPosition", "arg": 0 }], "assign": "x" })),
    );
    p.insert(
        "y".into(),
        code(
            json!({ "ctorArg": 1, "setters": [{ "name": "setPosition", "arg": 1, "shared": 0 }] }),
        ),
    );
    p.insert(
        "scaleX".into(),
        code(json!({ "setters": [{ "name": "setScale", "arg": 0 }] })),
    );
    p.insert(
        "originY".into(),
        code(json!({ "setters": [{ "name": "setOrigin", "arg": 1, "shared": 0 }] })),
    );
    p.insert("texture".into(), code(json!({ "ctorArg": 2 })));
    p.insert(
        "fontSize".into(),
        code(json!({ "ctorArg": 3, "ctorKey": "fontSize" })),
    );
    p.insert("fillColor".into(), code(json!({ "ctorArg": 4 })));
    p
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
    let p = props();
    let (line, col) = at("image(640");
    let change = |prop: &str, value: Value| Change {
        prop: prop.into(),
        code: p[prop].clone(),
        value,
    };
    let out = sites::edit(
        Lang::TypeScript,
        LEVEL,
        line,
        col,
        &[change("x", json!(700)), change("y", json!(300))],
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
        Lang::TypeScript,
        &out.text,
        line,
        col,
        &[change("x", json!(640)), change("y", json!(288))],
    )
    .unwrap();
    assert_eq!(back.text, LEVEL);

    // A constant keeps its hex style; the loop's computed x is refused.
    let (line, col) = at("image(100");
    let coin = sites::edit(
        Lang::TypeScript,
        LEVEL,
        line,
        col,
        &[change("x", json!(1)), change("y", json!(300))],
    )
    .unwrap();
    assert!(coin.text.contains("const COIN_Y = 0x12c;"));
    assert_eq!(coin.refused.len(), 1);
}

/// Every way Phaser code makes an object, and what a drag to 7 and a new scale write there.
#[test]
fn each_way_to_make_an_object_can_be_edited() {
    let mut p = props();
    p.insert(
        "x".into(),
        code(json!({ "ctorArg": 0, "config": "x",
            "setters": [{ "name": "setPosition", "arg": 0 }], "assign": "x" })),
    );
    let change = |prop: &str, value: Value| Change {
        prop: prop.into(),
        code: p[prop].clone(),
        value,
    };
    let edited = |line: &str, prop: &str| {
        let src = format!("function create() {{\n  {line}\n}}\n");
        let site = sites::scan(Lang::TypeScript, &src).remove(0);
        let to = [change(prop, json!(7))];
        let out = sites::edit(Lang::TypeScript, &src, site.line, site.col, &to).unwrap();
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
    let site = sites::scan(Lang::TypeScript, src).remove(0);
    let x = &props()["x"];
    let kind = sites::Kind::Object;
    let line = |to: &sites::Rewrite| {
        let out = sites::rewrite(Lang::TypeScript, src, site.line, site.col, x, to, kind).unwrap();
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
            loader: Some("./content-loader".into()),
        }),
        r#"this.add.image(content.config("level").hero.x, 2, "a");"#
    );
}
