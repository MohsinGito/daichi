//! A rigged character as pictures (`daichi anim export`, Use in game without a character player).

use std::path::{Path, PathBuf};

use daichi_engine::anim_sheet::{self, Options};
use daichi_engine::game_rig::GameCopy;
use daichi_engine::{anim, anim_tool, characters};
use daichi_project::{Project, fsutil};
use serde_json::{Value, json};

/// Makes `<id>.paper` of `<id>.sheet.json`, and takes it away with it.
const CONVERT: &str = r#"
const fs = require("node:fs");
const [file] = process.argv.slice(2);
const out = file.replace(".sheet.json", ".paper");
if (fs.existsSync(file)) fs.writeFileSync(out, Object.keys(JSON.parse(fs.readFileSync(file))).join(" "));
else fs.rmSync(out);
"#;

/// A game with one rigged character, on an engine of its own that has no character player.
fn game(root: &Path) -> Project {
    let project =
        daichi_project::init::init(root, daichi_project::init::InitOptions::default()).unwrap();
    let engine = project.meta_dir().join("engine");
    std::fs::create_dir_all(&engine).unwrap();
    std::fs::write(engine.join("convert.cjs"), CONVERT).unwrap();
    fsutil::write_json(
        &engine.join("engine.json"),
        &json!({
            "id": "paper",
            "label": "Paper",
            "sheet": { "cmd": "node .daichi/engine/convert.cjs $FILE" },
        }),
    )
    .unwrap();
    anim::create(&project, "wren", "blob", None, None).unwrap();
    let character = project.meta_dir().join("characters/wren");
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("../cli/tests/fixtures/wren");
    std::fs::create_dir_all(character.join("parts")).unwrap();
    for file in ["body.json", "parts/body.png", "parts/face.png"] {
        std::fs::copy(src.join(file), character.join(file)).unwrap();
    }
    set_length(&project, 60);
    Project::open(root).unwrap()
}

fn set_length(project: &Project, length: u32) {
    let data = json!({ "name": "idle", "kind": "loop", "fps": 30, "length": length,
        "poses": [{ "at": 0 }, { "at": length / 2, "hip": { "y": 2 } }] });
    anim::save_move(project, "wren", "idle", &data, None).unwrap();
}

fn read(path: &Path) -> Value {
    fsutil::read_json(path).unwrap()
}

/// The files in a folder of the game, by name.
fn files(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

#[test]
fn use_in_game_gives_pictures_to_an_engine_without_a_player() {
    if !anim_tool::available() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let project = game(dir.path());
    let folder = dir.path().join("characters");

    let entry = characters::register(&project, "wren").unwrap();
    assert!(entry.registered);
    assert_eq!(
        entry.shipped_path.as_deref(),
        Some("characters/wren.sheet.json")
    );
    assert_eq!(entry.game_copy, Some(GameCopy::Current));
    assert_eq!(
        files(&folder),
        ["wren.paper", "wren.png", "wren.sheet.json"]
    );

    let sheet = read(&folder.join("wren.sheet.json"));
    let page = &sheet["pages"][0];
    let png = std::fs::read(folder.join("wren.png")).unwrap();
    let png = daichi_engine::rig::png::decode(&png).unwrap();
    assert_eq!(page["width"], json!(png.width));
    assert_eq!(page["height"], json!(png.height));
    let frames = sheet["frames"].as_array().unwrap();
    for frame in frames {
        let n = |i: usize| frame[i].as_i64().unwrap();
        assert!(n(1) >= 2 && n(1) + n(3) + 2 <= i64::from(png.width));
        assert!(n(2) >= 2 && n(2) + n(4) + 2 <= i64::from(png.height));
        // The feet are in or just below the picture.
        assert!(n(5) < 0 && n(5) + n(3) > 0 && n(6) < 0);
    }
    let idle = &sheet["moves"]["idle"];
    // 60 frames of a move at 30 a second are two seconds.
    assert_eq!(idle["loop"], json!(true));
    assert_eq!(idle["frames"].as_array().unwrap().len(), 48);
    assert!(
        idle["frames"]
            .as_array()
            .unwrap()
            .iter()
            .all(|f| f.as_u64().unwrap() < frames.len() as u64)
    );

    characters::unregister(&project, "wren").unwrap();
    assert!(!characters::is_registered(&project, "wren"));
    assert_eq!(files(&folder), [""; 0]);
}

#[test]
fn an_export_is_made_again_as_it_was_asked_for() {
    if !anim_tool::available() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let project = game(dir.path());
    let again = || anim_sheet::export_if_needed(&project, "wren", || true).unwrap();
    // A game without the character gets nothing.
    assert_eq!(again(), None);

    let art = dir.path().join("art");
    let options = Options {
        fps: Some(12.0),
        scale: Some(0.5),
        to: Some("art".into()),
        ..Options::default()
    };
    // Whose picture this is, Daichi can't know: it stays.
    std::fs::create_dir(&art).unwrap();
    std::fs::write(art.join("wren.png"), "mine").unwrap();
    let refused = anim_sheet::export(&project, "wren", &options).unwrap_err();
    assert!(refused.to_string().contains("art/wren.png"), "{refused}");
    assert_eq!(files(&art), ["wren.png"]);
    std::fs::remove_file(art.join("wren.png")).unwrap();

    let made = anim_sheet::export(&project, "wren", &options).unwrap();
    assert_eq!(made.path, "art/wren.sheet.json");
    let file: PathBuf = art.join("wren.sheet.json");
    let idle = |file: &Path| {
        read(file)["moves"]["idle"]["frames"]
            .as_array()
            .unwrap()
            .len()
    };
    assert_eq!(idle(&file), 24);
    assert_eq!(again(), None);

    set_length(&project, 90);
    assert_eq!(
        characters::game_copy(&project, "wren"),
        Some(GameCopy::Behind)
    );
    let before = std::fs::read(&file).unwrap();
    assert_eq!(
        anim_sheet::export_if_needed(&project, "wren", || false).unwrap(),
        None
    );
    assert_eq!(std::fs::read(&file).unwrap(), before);
    let made = again().unwrap();
    assert_eq!((made.scale, idle(&file)), (0.5, 36));
    assert_eq!(read(&file)["options"], json!({ "fps": 12.0, "scale": 0.5 }));
    assert_eq!(
        characters::game_copy(&project, "wren"),
        Some(GameCopy::Current)
    );

    // Another folder: the old one is empty then.
    let options = Options {
        to: Some("pictures".into()),
        moves: Some(vec!["idle".into()]),
        ..Options::default()
    };
    anim_sheet::export(&project, "wren", &options).unwrap();
    assert_eq!(files(&art), [""; 0]);
    let folder = dir.path().join("pictures");
    assert_eq!(
        files(&folder),
        ["wren.paper", "wren.png", "wren.sheet.json"]
    );
    let sheet = read(&folder.join("wren.sheet.json"));
    assert_eq!(
        sheet["options"],
        json!({ "fps": 12.0, "scale": 0.5, "moves": ["idle"] })
    );
}

#[test]
fn an_engine_with_a_player_gets_the_rig() {
    if !anim_tool::available() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let project = game(dir.path());
    let loader = project.meta_dir().join("engine/loader");
    std::fs::create_dir_all(&loader).unwrap();
    std::fs::write(loader.join("characters.ts"), "").unwrap();
    let project = Project::open(dir.path()).unwrap();
    let entry = characters::register(&project, "wren").unwrap();
    assert_eq!(
        entry.shipped_path.as_deref(),
        Some("src/characters/wren.rig.json")
    );
    assert_eq!(files(&dir.path().join("characters")), [""; 0]);
}
