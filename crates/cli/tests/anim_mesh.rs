//! `daichi anim mesh` (doc 19, engine split): a bendy piece meshed over three joints listens to all
//! three, the body keeps the list, and a denser mesh has more vertices.

use std::path::Path;
use std::process::Command;

use daichi_project::init::{InitOptions, init};
use serde_json::Value;

fn daichi(root: &Path, args: &[&str]) -> (bool, String) {
    let out = Command::new(env!("CARGO_BIN_EXE_daichi"))
        .args(args)
        .arg("--project")
        .arg(root)
        .output()
        .unwrap();
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    (out.status.success(), text)
}

fn copy_dir(from: &Path, to: &Path) {
    std::fs::create_dir_all(to).unwrap();
    for e in std::fs::read_dir(from).unwrap().flatten() {
        let target = to.join(e.file_name());
        if e.path().is_dir() {
            copy_dir(&e.path(), &target);
        } else {
            std::fs::copy(e.path(), target).unwrap();
        }
    }
}

#[test]
fn a_piece_meshed_over_three_joints_listens_to_all_of_them() {
    if which::which("node").is_err() {
        eprintln!("skipped: the animation tool needs node");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let project = init(root, InitOptions::default()).unwrap();
    daichi_engine::anim::create(&project, "wren", "blob", Some("Wren"), None).unwrap();
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let character = root.join(".daichi/characters/wren");
    copy_dir(&fixtures.join("wren"), &character);

    let (ok, out) = daichi(
        root,
        &[
            "anim",
            "mesh",
            "wren",
            "body",
            "--bones",
            "hip,chest,head",
            "--json",
        ],
    );
    assert!(ok, "{out}");
    let r: Value = serde_json::from_str(&out).unwrap();
    let pulls: Vec<&str> = r["mesh"]["pulls"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|p| p[0].as_str())
        .collect();
    for j in ["hip", "chest", "head"] {
        assert!(pulls.contains(&j), "{j} missing: {r}");
    }
    assert!(r["mesh"]["maxPerVertex"].as_u64().unwrap() <= 5);
    assert!(
        r["render"]["out"]
            .as_str()
            .is_some_and(|p| Path::new(p).is_file())
    );
    let body: Value =
        serde_json::from_str(&std::fs::read_to_string(character.join("body.json")).unwrap())
            .unwrap();
    assert_eq!(
        body["pieces"][0]["bones"],
        serde_json::json!(["hip", "chest", "head"])
    );
    let before = r["mesh"]["vertices"].as_u64().unwrap();

    let (ok, out) = daichi(
        root,
        &["anim", "mesh", "wren", "body", "--density", "2", "--json"],
    );
    assert!(ok, "{out}");
    let dense: Value = serde_json::from_str(&out).unwrap();
    assert!(
        dense["mesh"]["vertices"].as_u64().unwrap() > before,
        "{out}"
    );

    let (ok, out) = daichi(
        root,
        &["anim", "mesh", "wren", "body", "--bones", "hip,tail"],
    );
    assert!(!ok && out.contains("no joint tail"), "{out}");
    let (ok, out) = daichi(root, &["anim", "mesh", "wren", "body"]);
    assert!(ok && out.contains("joints per vertex"), "{out}");
}

/// The scene's image work in the Rust builder: the plan's guide, the stack check and the lift
/// test write their pictures.
#[test]
fn scene_plan_assemble_and_lift() {
    if which::which("node").is_err() {
        eprintln!("skipped: the animation tool needs node");
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let project = init(root, InitOptions::default()).unwrap();
    daichi_engine::anim::create(&project, "wren", "blob", Some("Wren"), None).unwrap();
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let character = root.join(".daichi/characters/wren");
    copy_dir(&fixtures.join("wren"), &character);
    // The body picture stands in for the master painting.
    std::fs::copy(
        character.join("parts/body.png"),
        character.join("master.png"),
    )
    .unwrap();
    // Each piece's picture, placed over the whole canvas.
    std::fs::create_dir_all(character.join("scene/pieces")).unwrap();
    for part in ["body", "face"] {
        std::fs::copy(
            character.join(format!("parts/{part}.png")),
            character.join(format!("scene/pieces/{part}.png")),
        )
        .unwrap();
    }
    let scene = serde_json::json!({
        "canvas": [200, 200],
        "pieces": [
            { "name": "body", "joint": "hip", "make": "cut", "image": "scene/pieces/body.png",
              "x": 100, "y": 100, "outline": [[20, 20], [180, 20], [180, 190], [20, 190]] },
            { "name": "face", "joint": "head", "image": "scene/pieces/face.png",
              "x": 100, "y": 100, "outline": [[60, 40], [140, 40], [140, 120], [60, 120]] }
        ]
    });
    std::fs::write(character.join("scene.json"), scene.to_string()).unwrap();

    // The plan's guide and key, one line per piece with its joint.
    let (ok, out) = daichi(root, &["anim", "plan", "wren", "--json"]);
    assert!(ok, "{out}");
    let r: Value = serde_json::from_str(&out).unwrap();
    assert!(Path::new(r["out"].as_str().unwrap()).is_file(), "{r}");
    assert_eq!(r["key"].as_array().map(Vec::len), Some(2), "{r}");
    assert!(
        r["key"][0]
            .as_str()
            .unwrap()
            .starts_with("1 body #e6194b hip cut box 20,20,160,170"),
        "{r}"
    );
    assert_eq!(r["issues"], serde_json::json!([]), "{r}");

    let (ok, out) = daichi(root, &["anim", "assemble", "wren", "--json"]);
    assert!(ok, "{out}");
    let r: Value = serde_json::from_str(&out).unwrap();
    assert!(r["holes"].as_f64().unwrap() < 0.2, "{r}");
    let (ok, out) = daichi(
        root,
        &["anim", "lift", "wren", "face", "--angle", "40", "--json"],
    );
    assert!(ok, "{out}");
    let r: Value = serde_json::from_str(&out).unwrap();
    assert_eq!(r["moved"], serde_json::json!(["face"]), "{r}");
}
