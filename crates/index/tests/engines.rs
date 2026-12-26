//! Hand edits in code as people write it for engines whose lines name a vector, a colour, a
//! component or an object made before (`code.json`). Each case says what stands in the code, what
//! is changed, and the line after it. What Daichi can't be sure of must be refused, never written
//! somewhere else.

use daichi_index::Lang;
use daichi_index::sites::{self, Change, ValueKind};
use daichi_project::code_rules::CodeRules;
use serde_json::{Value, json};

/// Its lines, and what the edited thing shows in the game.
struct Engine(CodeRules, sites::Values);

/// `line:col` of the first `at` in the code.
fn place(code: &str, at: &str) -> (u32, u32) {
    let before = &code[..code
        .find(at)
        .unwrap_or_else(|| panic!("{at} not in\n{code}"))];
    let line = before.matches('\n').count() + 1;
    let col = before.len() - before.rfind('\n').map_or(0, |i| i + 1) + 1;
    (u32::try_from(line).unwrap(), u32::try_from(col).unwrap())
}

impl Engine {
    fn new(rules: Value) -> Self {
        Self(serde_json::from_value(rules).unwrap(), sites::Values::new())
    }

    /// The code after an edit of the thing made at `at`; `!` and why when it is refused.
    fn edit(&self, code: &str, at: &str, to: &[(&str, Value)]) -> String {
        self.edit_at(code, place(code, at), to)
    }

    fn edit_at(&self, code: &str, (line, col): (u32, u32), to: &[(&str, Value)]) -> String {
        let to: Vec<_> = (to.iter())
            .map(|(prop, value)| Change {
                prop: (*prop).to_owned(),
                value: value.clone(),
            })
            .collect();
        match sites::edit(&self.0, Lang::TypeScript, code, line, col, &to, &self.1) {
            Err(why) => format!("! {why}"),
            Ok(out) if !out.refused.is_empty() => {
                assert_eq!(out.text == code, out.written.is_empty());
                format!("! {}", out.refused[0].1)
            }
            Ok(out) => {
                let lines = |text: &str| text.lines().count();
                assert_eq!(
                    lines(code),
                    lines(&out.text),
                    "an edit moved the lines below it"
                );
                out.text
            }
        }
    }

    /// Only the lines an edit changed.
    fn line(&self, code: &str, at: &str, to: &[(&str, Value)]) -> String {
        let out = self.edit(code, at, to);
        if out.starts_with('!') {
            return out;
        }
        let changed = code.lines().zip(out.lines()).filter(|(was, is)| was != is);
        let changed: Vec<_> = changed.map(|(_, is)| is.trim()).collect();
        changed.join(" / ")
    }

    /// What the Inspector is told of a value.
    fn says(&self, code: &str, at: &str, prop: &str) -> String {
        let (line, col) = place(code, at);
        let info = sites::describe_site(&self.0, Lang::TypeScript, code, line, col).unwrap();
        info.props
            .get(prop)
            .map_or("nothing".to_owned(), |v| match v.kind {
                ValueKind::Absent => "absent".to_owned(),
                ValueKind::Computed if v.shared => format!("whole {}", v.text),
                ValueKind::Computed => format!("computed {}", v.text),
                _ => v.value.clone().unwrap().to_string(),
            })
    }
}

fn babylon() -> Engine {
    Engine::new(json!({
        "make": [
            "CreateBox|CreateSphere(_, { width, height, diameter }, _)",
            "new PointLight(_, new Vector3(x, y, z), _)",
            "new StandardMaterial(_, _)",
            "new TextBlock(_, text)",
            "Button.CreateSimpleButton(_, text)",
            "addControl(made)"
        ],
        "set": [
            ".position = new Vector3(x, y, z)",
            ".position = Vector3.Zero()",
            ".position.set(x, y, z)",
            ".position.x = x", ".position.y = y", ".position.z = z",
            ".rotation = new Vector3(rotationX, rotationY, rotationZ)",
            ".rotation.x = rotationX", ".rotation.y = rotationY", ".rotation.z = rotationZ",
            ".scaling.setAll(scaleX, scaleY = scaleX, scaleZ = scaleX)",
            ".intensity = intensity",
            ".diffuse = new Color3(color.r, color.g, color.b)",
            ".diffuse = Color3.FromHexString(color)",
            ".material = made",
            ".material.diffuseColor = new Color3(color.r, color.g, color.b)",
            ".material.diffuseColor = Color3.FromHexString(color)",
            ".material.alpha = alpha",
            ".textBlock.text = text",
            ".background = background"
        ]
    }))
}

fn pixi() -> Engine {
    Engine::new(json!({
        "make": [
            "new Sprite({ texture, x, y, position: { x, y }, scale: scaleX|scaleY, scale: { x: scaleX, y: scaleY } })",
            "new Sprite(texture)",
            "Sprite.from(texture)",
            "new Graphics()",
            "addChild(made)"
        ],
        "set": [
            ".rect(_, _, width, height)",
            ".fill(color)",
            ".fill({ color, alpha: fillAlpha })",
            ".position.set(x, y = x)",
            ".position = { x, y }",
            ".x = x", ".y = y",
            ".scale = scaleX|scaleY",
            ".scale.set(scaleX, scaleY = scaleX)",
            ".alpha = alpha",
            ".tint = tint"
        ],
        "chains": ["rect", "fill", "stroke"]
    }))
}

fn playcanvas() -> Engine {
    Engine::new(json!({
        "make": ["new Entity(_)", "addChild(made)", "made.addComponent|setPosition|setLocalPosition(_)"],
        "set": [
            ".setLocalPosition(new Vec3(x, y, z))",
            ".setLocalPosition(x = 0, y = 0, z = 0)",
            ".setLocalEulerAngles(rotationX = 0, rotationY = 0, rotationZ = 0)",
            ".setLocalScale(scaleX = 1, scaleY = 1, scaleZ = 1)",
            ".enabled = enabled",
            ".addComponent(\"element\", { text })",
            ".addComponent(*, { material: made })",
            ".addComponent(*, { *: new Color(*.*.r, *.*.g, *.*.b) })",
            ".addComponent(*, { *: new Vec3(*.*.x, *.*.y, *.*.z) })",
            ".addComponent(\"light\", { color: [light.color.r, light.color.g, light.color.b] })",
            ".addComponent(*, { *: *.* })",
            ".*.* = new Color(*.*.r, *.*.g, *.*.b)",
            ".*.* = *.*"
        ]
    }))
}

fn three() -> Engine {
    Engine::new(json!({
        "make": ["new Mesh(_, _)", "new PointLight(color, intensity)", "add(made)"],
        "set": [
            ".position.set(x, y, z)", ".position.x = x", ".position.y = y", ".position.z = z",
            ".rotation.y = rotationY",
            ".scale.setScalar(scaleX, scaleY = scaleX, scaleZ = scaleX)"
        ]
    }))
}

#[test]
fn a_vector_made_in_the_line() {
    let b = babylon();
    let code = "const box = MeshBuilder.CreateBox(\"box\", { width: 2 }, scene);\n\
                box.position = new Vector3(1, 0.5, 2);\n\
                box.rotation = new BABYLON.Vector3(0, -Math.PI / 4, 0);\n\
                const lamp = new PointLight(\"lamp\", new Vector3(0, 8, 0), scene);\n\
                lamp.diffuse = Color3.FromHexString(\"#ffcc88\");\n";
    assert_eq!(
        b.line(code, "CreateBox", &[("x", json!(3)), ("z", json!(-2))]),
        "box.position = new Vector3(3, 0.5, -2);"
    );
    // Plain numbers and Math.PI come to a number, which takes their place.
    assert_eq!(
        b.says(code, "CreateBox", "rotationY"),
        "-0.7853981633974483"
    );
    assert_eq!(
        b.line(code, "CreateBox", &[("rotationY", json!(1.5))]),
        "box.rotation = new BABYLON.Vector3(0, 1.5, 0);"
    );
    assert_eq!(
        b.line(code, "new PointLight", &[("y", json!(6))]),
        "const lamp = new PointLight(\"lamp\", new Vector3(0, 6, 0), scene);"
    );
    assert_eq!(
        b.line(code, "new PointLight", &[("color", json!("#ff0000"))]),
        "lamp.diffuse = Color3.FromHexString(\"#ff0000\");"
    );
    // A key that isn't there yet goes into the options.
    assert_eq!(
        b.line(code, "CreateBox", &[("height", json!(3))]),
        "const box = MeshBuilder.CreateBox(\"box\", { width: 2, height: 3 }, scene);"
    );
}

#[test]
fn a_place_from_elsewhere_is_left_alone() {
    let b = babylon();
    let code = "function crate(spawn: Vector3) {\n  const box = MeshBuilder.CreateBox(\"box\", {}, scene);\n  box.position = spawn;\n}\n";
    // One number can't stand for the whole of `spawn`.
    assert_eq!(b.says(code, "CreateBox", "x"), "whole spawn");
    assert_eq!(
        b.line(code, "CreateBox", &[("x", json!(3))]),
        "! x is computed here (spawn)"
    );
    let (line, col) = place(code, "CreateBox");
    let to = sites::Rewrite::Number(json!(3));
    assert!(sites::rewrite(&b.0, Lang::TypeScript, code, line, col, "x", &to).is_err());

    // Set after that, it counts.
    let after = code.replace("= spawn;", "= spawn;\n  box.position.y = 2;");
    assert_eq!(b.says(&after, "CreateBox", "y"), "2");
    assert_eq!(b.says(&after, "CreateBox", "z"), "whole spawn");

    // `Vector3.Zero()` and `new Vector3()` name nothing: it can be added, behind that.
    for nothing in ["Vector3.Zero()", "new Vector3()"] {
        let code = code.replace("spawn;", &format!("{nothing};"));
        assert_eq!(b.says(&code, "CreateBox", "x"), "absent");
        assert_eq!(
            b.line(&code, "CreateBox", &[("x", json!(3))]),
            format!("box.position = {nothing}; box.position.x = 3;")
        );
    }
}

#[test]
fn a_value_not_set_yet_keeps_every_line_where_it_is() {
    let b = babylon();
    let code = "const a = MeshBuilder.CreateBox(\"a\", {}, scene);\n\
                a.position.y = 1; // up\n\
                const b = MeshBuilder.CreateBox(\"b\", {}, scene)\n\
                b.position.y = 1\n";
    let (first, second) = (place(code, "CreateBox"), place(code, "CreateBox(\"b\""));
    // The game still names both by the lines they had when it was loaded.
    let one = b.edit_at(code, first, &[("x", json!(5)), ("z", json!(6))]);
    let two = b.edit_at(&one, second, &[("x", json!(7))]);
    let three = b.edit_at(&two, first, &[("x", json!(8))]);
    assert_eq!(
        three,
        "const a = MeshBuilder.CreateBox(\"a\", {}, scene);\n\
         a.position.y = 1; a.position.x = 8; a.position.z = 6; // up\n\
         const b = MeshBuilder.CreateBox(\"b\", {}, scene)\n\
         b.position.y = 1; b.position.x = 7\n"
    );
    // Without a variable there is nothing to write it on.
    let bare = "shadows.add(MeshBuilder.CreateBox(\"a\", {}, scene));\n";
    assert_eq!(
        b.line(bare, "CreateBox", &[("x", json!(1))]),
        "! x isn't set in this call"
    );
    // Nor for a value that needs a name the file may not have (`new Color3`).
    let lamp = "const lamp = new PointLight(\"lamp\", spot, scene);\n";
    assert_eq!(b.says(lamp, "new PointLight", "color"), "nothing");
}

#[test]
fn two_on_one_line_are_never_mixed_up() {
    let t = three();
    let code = "row.push(new PointLight(1, 2), new PointLight(3, 4));\n";
    let second = place(code, "new PointLight(3");
    let one = t.edit(
        code,
        "new PointLight(1",
        &[("intensity", json!(123_456_789_012_i64))],
    );
    // The second has moved on; its old place is in the first now.
    assert!(
        t.edit_at(&one, second, &[("intensity", json!(9))])
            .starts_with("! no object-making")
    );
    assert_eq!(
        t.edit_at(code, second, &[("intensity", json!(9))]),
        "row.push(new PointLight(1, 2), new PointLight(3, 9));\n"
    );
}

#[test]
fn what_is_made_before_is_the_one_in_scope() {
    let b = babylon();
    let red = [("color", json!("#ff8000"))];
    let code = "function wood() {\n  const mat = new StandardMaterial(\"wood\", scene);\n  mat.diffuseColor = new Color3(0, 0, 1);\n}\n\
                function crate(mat: StandardMaterial) {\n  const box = MeshBuilder.CreateBox(\"box\", {}, scene);\n  box.material = mat;\n}\n";
    // A parameter: nobody knows which material that is.
    assert_eq!(b.says(code, "CreateBox", "color"), "nothing");

    let code = "const mat = new StandardMaterial(\"a\", scene);\nmat.diffuseColor = new Color3(0.1, 0.2, 0.3);\n\
                function crate() {\n  const mat = new StandardMaterial(\"b\", scene);\n  mat.diffuseColor = new Color3(0.4, 0.5, 0.6);\n\
                  const box = MeshBuilder.CreateBox(\"box\", {}, scene);\n  box.material = mat;\n}\n";
    assert_eq!(
        b.line(code, "CreateBox", &red),
        "mat.diffuseColor = new Color3(1, 0.502, 0);"
    );
    assert!(
        b.edit(code, "CreateBox", &red)
            .contains("new Color3(0.1, 0.2, 0.3)")
    );

    // Given again: what is set after that belongs to the second.
    let code = "let mat = new StandardMaterial(\"a\", scene);\nmat.diffuseColor = new Color3(0.1, 0.2, 0.3);\n\
                const one = MeshBuilder.CreateBox(\"one\", {}, scene);\none.material = mat;\n\
                mat = new StandardMaterial(\"b\", scene);\nmat.diffuseColor = new Color3(0.4, 0.5, 0.6);\n\
                const two = MeshBuilder.CreateBox(\"two\", {}, scene);\ntwo.material = mat;\n";
    assert!(
        b.edit(code, "CreateBox(\"one\"", &red)
            .contains("new Color3(1, 0.502, 0);\nconst one")
    );
    assert!(
        b.edit(code, "CreateBox(\"two\"", &red)
            .contains("new Color3(1, 0.502, 0);\nconst two")
    );
    // Given in a branch: it may be either.
    let code = "let mat = new StandardMaterial(\"a\", scene);\nmat.diffuseColor = new Color3(0.1, 0.2, 0.3);\n\
                if (night) mat = new StandardMaterial(\"b\", scene);\n\
                const box = MeshBuilder.CreateBox(\"box\", {}, scene);\nbox.material = mat;\n";
    assert_eq!(b.says(code, "CreateBox", "color"), "nothing");
}

#[test]
fn fields_of_a_class() {
    let b = babylon();
    let code = "class Shop {\n  private paint = new StandardMaterial(\"paint\", scene);\n  build() {\n    this.paint.diffuseColor = new Color3(0, 0, 1);\n\
                    const box = MeshBuilder.CreateBox(\"box\", {}, scene);\n    box.material = this.paint;\n  }\n}\n";
    assert_eq!(
        b.line(code, "CreateBox", &[("color", json!("#ffffff"))]),
        "this.paint.diffuseColor = new Color3(1, 1, 1);"
    );

    let p = pixi();
    let code = "class Level {\n  private hero = new Sprite(art);\n  private coin = Sprite.from(\"coin\");\n  constructor() {\n    this.hero.position.set(100, 200);\n\
                    this.addChild(this.hero);\n    this.box = new Sprite(art);\n    this.addChild(this.box, this.coin);\n    this.addChild(this.coin);\n  }\n}\n";
    assert_eq!(
        p.line(code, "addChild(this.hero)", &[("y", json!(5))]),
        "this.hero.position.set(100, 5);"
    );
    assert_eq!(
        p.line(code, "addChild(this.coin)", &[("texture", json!("gem"))]),
        "private coin = Sprite.from(\"gem\");"
    );
    // Two are handed over in one call: nobody can tell which is meant.
    assert!(
        p.line(code, "addChild(this.box", &[("x", json!(5))])
            .starts_with("! no object-making")
    );
    // The field is given in two places: it may be either.
    let two = code.replace(
        "this.addChild(this.hero);",
        "this.addChild(this.hero);\n    if (big) this.hero = new Sprite(big);",
    );
    assert!(
        p.line(&two, "addChild(this.hero)", &[("y", json!(5))])
            .starts_with('!')
    );
}

#[test]
fn a_chain_behind_the_call_that_makes_it() {
    let p = pixi();
    let code = "const bar = new Graphics().rect(0, 0, 200, 20).fill(0xff0000);\nbar.x = 40;\nstage.addChild(bar);\n";
    assert_eq!(
        p.line(
            code,
            "addChild",
            &[("width", json!(120)), ("color", json!(255))]
        ),
        "const bar = new Graphics().rect(0, 0, 120, 20).fill(0x0000ff);"
    );
    assert_eq!(
        p.line(code, "new Graphics", &[("x", json!(50))]),
        "bar.x = 50;"
    );
    // Its other calls give nothing back, so none is written behind them: a line of its own.
    assert_eq!(
        p.line(code, "new Graphics", &[("alpha", json!(0.5))])
            .as_str(),
        "const bar = new Graphics().rect(0, 0, 200, 20).fill(0xff0000); bar.alpha = 0.5;"
    );
    let gradient = code.replace("0xff0000", "{ color: 0xff0000, alpha: 0.5 }");
    assert_eq!(
        p.line(&gradient, "new Graphics", &[("fillAlpha", json!(1))]),
        "const bar = new Graphics().rect(0, 0, 200, 20).fill({ color: 0xff0000, alpha: 1 });"
    );
}

#[test]
fn a_call_that_gives_back_what_it_is_handed() {
    let p = Engine::new(json!({
        "make": ["new Box(size)"], "set": [".x = x"], "passes": ["addChild"]
    }));
    let x = |code: &str| p.line(code, "new Box", &[("x", json!(5))]);
    assert_eq!(
        x("const box = world.addChild(new Box(2));\nbox.x = 1;\n"),
        "box.x = 5;"
    );
    assert_eq!(
        x("this.box = this.addChild(new Box(2));\n"),
        "this.box = this.addChild(new Box(2)); this.box.x = 5;"
    );
    // The variable is the first of two, and what another call gives back isn't known.
    let other = "! x isn't set in this call";
    assert_eq!(x("const a = world.addChild(lamp, new Box(2));\n"), other);
    assert_eq!(x("const a = world.wrap(new Box(2));\n"), other);
}

#[test]
fn options_a_call_does_not_have_yet_come_last() {
    let p = Engine::new(json!({ "make": ["new *({ x })"], "set": [".x = x"] }));
    let x = |code: &str, at: &str| p.line(code, at, &[("x", json!(5))]);
    assert_eq!(
        x("const hero = new Hero({ size: 2 });\n", "new Hero"),
        "const hero = new Hero({ size: 2, x: 5 });"
    );
    // The game's own class may take none.
    assert_eq!(
        x("const hero = new Hero();\n", "new Hero"),
        "const hero = new Hero(); hero.x = 5;"
    );
    assert_eq!(
        x("world.addChild(new Box());\n", "new Box"),
        "world.addChild(new Box({ x: 5 }));"
    );
}

#[test]
fn one_value_for_two_and_a_key_in_two_shapes() {
    let p = pixi();
    let one = "const hero = new Sprite({ texture, scale: 2 });\n";
    assert_eq!(p.says(one, "new Sprite", "scaleY"), "2");
    assert_eq!(
        p.line(
            one,
            "new Sprite",
            &[("scaleX", json!(3)), ("scaleY", json!(3))]
        ),
        "const hero = new Sprite({ texture, scale: 3 });"
    );
    assert!(
        p.line(
            one,
            "new Sprite",
            &[("scaleX", json!(3)), ("scaleY", json!(4))]
        )
        .contains("shares 2")
    );
    let two = "const hero = new Sprite({ texture, scale: { x: 2, y: 1 } });\nhero.position = { x: 4, y: 5 };\n";
    assert_eq!(
        p.line(two, "new Sprite", &[("scaleY", json!(3)), ("x", json!(6))]),
        "const hero = new Sprite({ texture, scale: { x: 2, y: 3 } }); / hero.position = { x: 6, y: 5 };"
    );
    let set = "const hero = Sprite.from(\"hero\");\nhero.scale = 2;\n";
    assert_eq!(
        p.line(set, "from", &[("scaleX", json!(3))]),
        "hero.scale = 3;"
    );
}

#[test]
fn what_only_says_something_about_a_type_is_looked_through() {
    let b = babylon();
    let code = "const go = Button.CreateSimpleButton(\"go\", \"Go\");\ngo.textBlock!.text = \"Play\";\n\
                const box = MeshBuilder.CreateBox(\"box\", {}, scene) as Mesh;\n(box.material as StandardMaterial).alpha = 0.5;\n";
    assert_eq!(
        b.line(code, "CreateSimpleButton", &[("text", json!("Start"))]),
        "go.textBlock!.text = \"Start\";"
    );
    assert_eq!(
        b.line(code, "CreateBox", &[("alpha", json!(1))]),
        "(box.material as StandardMaterial).alpha = 1;"
    );
}

#[test]
fn values_on_components() {
    let p = playcanvas();
    let code = "const light = new pc.Entity(\"light\");\n\
                light.addComponent(\"light\", {\n  type: \"directional\",\n  color: new pc.Color(1, 0.5, 0),\n  intensity: 2,\n});\n\
                light.setLocalEulerAngles(45, 0, 0);\n\
                app.root.addChild(light);\n";
    assert_eq!(p.says(code, "addChild", "light.type"), "\"directional\"");
    assert_eq!(p.says(code, "addChild", "light.color"), "\"#ff8000\"");
    // Any other value of it can be added, and only of a component the code gives it.
    assert_eq!(p.says(code, "addChild", "light.*"), "absent");
    assert_eq!(p.says(code, "addChild", "camera.*"), "nothing");
    assert_eq!(
        p.line(code, "addChild", &[("light.intensity", json!(3))]),
        "intensity: 3,"
    );
    assert_eq!(
        p.line(code, "addComponent", &[("light.color", json!("#ffffff"))]),
        "color: new pc.Color(1, 1, 1),"
    );
    assert_eq!(
        p.line(code, "new pc", &[("light.range", json!(20))]),
        "intensity: 2, range: 20,"
    );
    assert_eq!(
        p.line(code, "new pc", &[("camera.fov", json!(20))]),
        "! camera.fov isn't set in this call"
    );
    assert_eq!(
        p.line(code, "setLocal", &[("rotationY", json!(30))]),
        "! no object-making call at line 7 any more"
    );
    assert_eq!(
        p.line(code, "addChild", &[("rotationY", json!(30))]),
        "light.setLocalEulerAngles(45, 30, 0);"
    );
    // A place nobody set: the rest is what the engine starts with.
    assert_eq!(
        p.line(code, "addChild", &[("y", json!(4))]),
        "const light = new pc.Entity(\"light\"); light.setLocalPosition(0, 4, 0);"
    );

    assert_eq!(
        p.line(code, "addChild", &[("light.shade", json!("#ffffff"))]),
        "! light.shade isn't set in this call"
    );
    // Or what it has in the game, as a model with a size of its own.
    let mut shown = playcanvas();
    shown.1 =
        serde_json::from_value(json!({ "scaleX": 0.01, "scaleY": 0.01, "scaleZ": 0.010_000_2 }))
            .unwrap();
    assert_eq!(
        shown.line(code, "addChild", &[("scaleX", json!(0.02))]),
        "const light = new pc.Entity(\"light\"); light.setLocalScale(0.02, 0.01, 0.01);"
    );

    let code = "const lamp = new Entity();\nlamp.addComponent(\"light\");\nlamp.light!.intensity = 2;\nlamp.addComponent(\"camera\", { fov: FOV * 2, clearColor: SKY });\n";
    assert_eq!(
        p.line(code, "new Entity", &[("light.intensity", json!(3))]),
        "lamp.light!.intensity = 3;"
    );
    assert_eq!(
        p.line(code, "new Entity", &[("light.color", json!("#ff0000"))]),
        "lamp.addComponent(\"light\", { color: [1, 0, 0] });"
    );
    // A component that is kept may be changed by lines nobody reads.
    let kept = "const eye = new Entity();\nconst camera = eye.addComponent(\"camera\", {});\ncamera.fov = 60;\n";
    assert_eq!(p.says(kept, "new Entity", "camera.*"), "nothing");
    // The one is a number, the other may be a whole colour.
    assert_eq!(p.says(code, "new Entity", "camera.fov"), "computed FOV * 2");
    assert_eq!(p.says(code, "new Entity", "camera.clearColor"), "whole SKY");
}

#[test]
fn a_material_belongs_to_the_thing_it_is_on() {
    let engine = Engine::new(json!({
        "make": ["new Entity(_)"],
        "set": [
            ".addComponent(*, { material: made })",
            ".material.* = new Color(material.*.r, material.*.g, material.*.b)",
            ".material.* = material.*"
        ]
    }));
    let code = "const paint = new StandardMaterial();\npaint.diffuse = new Color(1, 0, 0);\npaint.gloss = 0.5;\npaint.update();\n\
                const box = new Entity(\"box\");\nbox.addComponent(\"render\", { type: \"box\", material: paint });\n";
    assert_eq!(
        engine.line(
            code,
            "new Entity",
            &[("material.diffuse", json!("#00ff00"))]
        ),
        "paint.diffuse = new Color(0, 1, 0);"
    );
    assert_eq!(
        engine.line(code, "new Entity", &[("material.gloss", json!(1))]),
        "paint.gloss = 1;"
    );
    // Nothing is added to it: other things may wear it.
    assert_eq!(
        engine.line(code, "new Entity", &[("material.opacity", json!(1))]),
        "! material.opacity isn't set in this call"
    );
}
