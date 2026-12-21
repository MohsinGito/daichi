//! Rigged characters (doc 19): create from a template, parts, moves, Use in game.

use daichi_engine::{anim, characters};
use daichi_project::{fsutil, schema};
use serde_json::{Value, json};

const PNG: &[u8] = &[137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0];

#[test]
#[allow(clippy::too_many_lines)]
fn rig_character_round_trip() {
    let dir = tempfile::tempdir().unwrap();
    // A game on `@daichi/runtime`: Use in game registers it in the content folder.
    std::fs::write(
        dir.path().join("package.json"),
        r#"{ "dependencies": { "@daichi/runtime": "file:.daichi/runtime" } }"#,
    )
    .unwrap();
    let project =
        daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
            .unwrap();

    let entry = anim::create(&project, "ronin", "humanoid", Some("Ronin"), None).unwrap();
    assert!(entry.error.is_none(), "{:?}", entry.error);
    assert_eq!(entry.data["dim"], "rig");
    assert_eq!(entry.data["use"], "character");
    assert!(anim::create(&project, "ronin", "humanoid", None, None).is_err());
    assert!(anim::create(&project, "other", "no-such-template", None, None).is_err());
    let chest = anim::create(&project, "chest", "prop", None, None).unwrap();
    assert_eq!(chest.data["use"], "prop");
    let badge = anim::create(&project, "badge", "prop", None, Some("ui")).unwrap();
    assert_eq!(badge.data["use"], "ui");
    assert!(anim::create(&project, "odd", "prop", None, Some("nope")).is_err());

    let state = anim::state(&project, "ronin").unwrap();
    assert!(state.body_error.is_none(), "{:?}", state.body_error);
    let joints = state.body["joints"].as_array().unwrap();
    let hip = joints.iter().find(|j| j["name"] == "hip").unwrap();
    // 0.47 body heights above the ground at y 960 on the canvas.
    assert_eq!(hip["at"], json!([512.0, 584.0]));
    assert_eq!(hip["parent"], "root");

    // Parts: names cleaned, looks split, non-PNGs refused.
    let state = anim::add_parts(
        &project,
        "ronin",
        None,
        vec![
            ("Torso.png".into(), PNG.to_vec()),
            ("hand_f--Fist.png".into(), PNG.to_vec()),
        ],
    )
    .unwrap();
    let parts: Vec<_> = state
        .parts
        .iter()
        .map(|p| (p.name.as_str(), p.base.as_str(), p.look.as_deref()))
        .collect();
    assert_eq!(
        parts,
        [
            ("hand_f--fist", "hand_f", Some("fist")),
            ("torso", "torso", None)
        ]
    );
    assert!(
        anim::add_parts(
            &project,
            "ronin",
            None,
            vec![("x.png".into(), b"GIF89a".to_vec())]
        )
        .is_err()
    );

    // Outfit parts go in their own folder and are listed with it.
    let state = anim::add_parts(
        &project,
        "ronin",
        Some("knight"),
        vec![("Torso.png".into(), PNG.to_vec())],
    )
    .unwrap();
    let knight: Vec<_> = state
        .parts
        .iter()
        .filter(|p| p.outfit.is_some())
        .map(|p| (p.path.as_str(), p.outfit.as_deref()))
        .collect();
    assert_eq!(
        knight,
        [(
            ".daichi/characters/ronin/parts/knight/torso.png",
            Some("knight")
        )]
    );
    assert!(anim::add_parts(&project, "ronin", Some("Bad Name"), vec![]).is_err());

    // A body edit is schema-checked.
    let mut body = state.body.clone();
    body["pieces"] = json!([{ "name": "torso", "image": "parts/torso.png", "joint": "chest" }]);
    anim::save_body(&project, "ronin", &body).unwrap();
    body["template"] = json!("robot");
    assert!(anim::save_body(&project, "ronin", &body).is_err());

    // Moves; then Use in game lists them in the shipped file.
    let slash = json!({
        "name": "ignored", "kind": "action", "length": 40,
        "poses": [
            { "at": 0, "role": "ready" },
            { "at": 9, "role": "contact", "spacing": "snap",
              "hand.r": { "to": [72, 38], "in": "chest", "look": "fist" }, "foot.l": { "pin": true } }
        ],
        "beats": [ { "at": 9, "moment": "slash-hit" }, { "at": 9, "signal": "hit" }, { "at": 8, "flash": "#ffffff" } ]
    });
    let state = anim::save_move(&project, "ronin", "slash", &slash, None).unwrap();
    assert_eq!(state.moves.len(), 1);
    assert_eq!(state.moves[0].data["name"], "slash");
    assert!(state.moves[0].error.is_none(), "{:?}", state.moves[0].error);
    assert!(anim::save_move(&project, "ronin", "Bad Name", &slash, None).is_err());
    assert!(anim::save_move(&project, "ronin", "x", &json!({ "kind": "action" }), None).is_err());

    // Curves (fine keys, layers, tangents), colour and draw-order keys, outfits with tints.
    let master = json!({
        "kind": "action", "length": 40, "additive": false,
        "poses": [ { "at": 0 } ],
        "curves": { "elbow.r": { "rotate": [[3, 4], [5, -2, "step"], [7, 1, "smooth"], [9, 0, 0.5, -1]] } },
        "layers": [ { "name": "shake", "weight": 0.5, "mute": false,
                      "curves": { "chest": { "x": [[0, 0], [2, 3]] } } } ],
        "colors": { "*": [[0, "#ffffff"], [3, "#ff4040", "step"], [8, "#ffffffcc"]] },
        "order": [ { "at": 6, "front": ["arm_f"], "above": { "hand_f": "arm_f" } }, { "at": 20 } ]
    });
    let state = anim::save_move(&project, "ronin", "master", &master, None).unwrap();
    let m = state.moves.iter().find(|m| m.name == "master").unwrap();
    assert!(m.error.is_none(), "{:?}", m.error);
    let bad = json!({ "kind": "action", "length": 4, "poses": [ { "at": 0 } ],
                      "curves": { "chest": { "rotate": [[1, 2, "bouncy"]] } } });
    assert!(anim::save_move(&project, "ronin", "bad", &bad, None).is_err());
    anim::delete_move(&project, "ronin", "master").unwrap();
    let mut dressed = anim::state(&project, "ronin").unwrap().body;
    dressed["pieces"][0]["tint"] = json!("parts/torso--tint.png");
    dressed["outfits"] = json!([
        { "name": "knight", "looks": { "torso": "parts/knight/torso.png", "torso--fist": "parts/knight/fist.png" },
          "masks": { "torso": "parts/knight/torso--tint.png" }, "dangles": [] },
        { "name": "blue", "tints": { "*": "#3355cc" } }
    ]);
    anim::save_body(&project, "ronin", &dressed).unwrap();
    dressed["outfits"][1]["tints"] = json!({ "torso": "blue" });
    assert!(anim::save_body(&project, "ronin", &dressed).is_err());

    let registered = characters::register(&project, "ronin").unwrap();
    assert!(registered.registered);
    let shipped_path = project
        .content_dir()
        .join("characters/ronin.character.json");
    let shipped: Value = fsutil::read_json(&shipped_path).unwrap();
    assert_eq!(schema::validate("character", &shipped), Vec::new());
    assert_eq!(
        shipped["moves"],
        json!([{ "name": "slash", "kind": "action", "frames": 40, "fps": 30,
                 "beats": [ { "at": 9, "moment": "slash-hit" }, { "at": 9, "signal": "hit" } ] }])
    );

    // Rename and delete keep the shipped file in step.
    let idle = json!({ "name": "idle", "kind": "loop", "length": 80, "poses": [ { "at": 0 } ] });
    anim::save_move(&project, "ronin", "idle", &idle, None).unwrap();
    let state = anim::save_move(&project, "ronin", "strike", &slash, Some("slash")).unwrap();
    let names: Vec<_> = state.moves.iter().map(|m| m.name.as_str()).collect();
    assert_eq!(names, ["idle", "strike"]);
    assert!(anim::save_move(&project, "ronin", "idle", &slash, Some("strike")).is_err());
    let state = anim::delete_move(&project, "ronin", "idle").unwrap();
    assert_eq!(state.moves.len(), 1);
    let shipped: Value = fsutil::read_json(&shipped_path).unwrap();
    let shipped_names: Vec<_> = shipped["moves"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["name"].as_str().unwrap())
        .collect();
    assert_eq!(shipped_names, ["strike"]);

    // The schema check covers body and move files.
    let move_file = project
        .meta_dir()
        .join("characters/ronin/moves/strike.move.json");
    std::fs::write(
        &move_file,
        r#"{ "name": "other", "kind": "action", "length": 4, "poses": [ { "at": 0 } ] }"#,
    )
    .unwrap();
    let issues = daichi_engine::checks::schema::check_project(&project);
    assert!(
        issues.iter().any(|i| i.code == "schema.id"
            && i.path.as_deref() == Some(".daichi/characters/ronin/moves/strike.move.json")),
        "{issues:?}"
    );
}

/// Fit (the Body tab's button) runs in the Rust builder on the base parts and saves nothing.
#[test]
fn fit_places_the_template_on_the_parts_without_saving() {
    let dir = tempfile::tempdir().unwrap();
    let project =
        daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
            .unwrap();
    anim::create(&project, "wren", "blob", None, None).unwrap();
    let character = dir.path().join(".daichi/characters/wren");
    assert!(anim::fit_body(&project, "wren").is_err(), "no parts yet");
    let fixtures =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../cli/tests/fixtures/wren/parts");
    std::fs::create_dir_all(character.join("parts")).unwrap();
    for name in ["body.png", "face.png"] {
        std::fs::copy(fixtures.join(name), character.join("parts").join(name)).unwrap();
    }
    let before = std::fs::read_to_string(character.join("body.json")).unwrap();
    let body = anim::fit_body(&project, "wren").unwrap();
    let pieces: Vec<&str> = body["pieces"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|p| p["name"].as_str())
        .collect();
    assert_eq!(pieces.len(), 2, "{body}");
    assert!(pieces.contains(&"body") && pieces.contains(&"face"));
    assert_eq!(body["template"], "blob");
    assert_eq!(
        std::fs::read_to_string(character.join("body.json")).unwrap(),
        before
    );
}

/// A `w`×`h` picture with a 40 px square of `rgba` on it.
fn square_on(w: u32, h: u32, rgba: [u8; 4]) -> daichi_engine::rig::png::Bitmap {
    let mut img = daichi_engine::rig::png::Bitmap {
        width: w,
        height: h,
        data: vec![0; (w * h * 4) as usize],
    };
    for y in 100..140 {
        for x in 120..160 {
            let i = ((y * w + x) * 4) as usize;
            img.data[i..i + 4].copy_from_slice(&rgba);
        }
    }
    img
}

/// An apply whose body step fails (a body that doesn't pass its schema) records what it drew, so
/// the next apply doesn't take the same redrawn part again: each take saves the scene, and the
/// watcher would apply again forever (2,400 torso copies in one game). The body takes the pieces
/// it missed once it can.
#[test]
fn a_failed_body_step_does_not_apply_again_and_again() {
    use daichi_engine::rig::png;
    use daichi_engine::{anim_tool, scene};

    let dir = tempfile::tempdir().unwrap();
    let project =
        daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
            .unwrap();
    anim::create(&project, "tansy", "blob", None, None).unwrap();
    let character = dir.path().join(".daichi/characters/tansy");
    let (w, h) = (256u32, 256u32);
    let square = |rgba| square_on(w, h, rgba);
    png::write(
        &character.join("scene/pieces/arm.png"),
        &square([200, 80, 40, 255]),
    )
    .unwrap();
    let mut placed = scene::Scene {
        canvas: Some([f64::from(w), f64::from(h)]),
        pieces: vec![scene::ScenePiece {
            name: "arm".into(),
            joint: Some("root".into()),
            image: Some("scene/pieces/arm.png".into()),
            x: Some(f64::from(w) / 2.0),
            y: Some(f64::from(h) / 2.0),
            scale: Some(1.0),
            ..scene::ScenePiece::default()
        }],
        ..scene::Scene::default()
    };
    scene::save(&project, "tansy", &placed).unwrap();
    anim_tool::scene_apply(&project, "tansy").unwrap();

    // A body that fails its schema (one bone where two are needed), with an arm the scene will
    // set again (so every apply tries to save it) and a stale box on it.
    let body_path = character.join("body.json");
    let mut bad: Value = fsutil::read_json(&body_path).unwrap();
    let pieces = bad["pieces"].as_array_mut().unwrap();
    let arm = pieces.iter_mut().find(|p| p["name"] == "arm").unwrap();
    arm["image"] = json!("parts/old-arm.png");
    arm["box"] = json!([1, 2, 3, 4]);
    pieces.push(
        json!({ "name": "junk", "image": "parts/junk.png", "joint": "root", "bones": ["root"] }),
    );
    fsutil::write_json(&body_path, &bad).unwrap();
    let pictures = || {
        std::fs::read_dir(character.join("scene/pieces"))
            .unwrap()
            .count()
    };
    let image = || {
        scene::read(&project, "tansy").unwrap().unwrap().pieces[0]
            .image
            .clone()
    };
    let tick = || std::thread::sleep(std::time::Duration::from_millis(5));

    // The part redrawn in place (an agent's redraw): taken into the scene once, not on every try.
    tick();
    png::write(
        &character.join("parts/arm.png"),
        &square([40, 80, 200, 255]),
    )
    .unwrap();
    for _ in 0..3 {
        tick();
        assert!(
            anim_tool::scene_apply(&project, "tansy").is_err(),
            "the body fails"
        );
    }
    assert_eq!(pictures(), 2, "one copy of the redrawn part");
    let taken = image();
    assert_ne!(taken.as_deref(), Some("scene/pieces/arm.png"));

    // A piece moved while the body can't be saved: its part is drawn once, the body takes it later.
    placed = scene::read(&project, "tansy").unwrap().unwrap();
    placed.pieces[0].x = Some(f64::from(w) / 2.0 - 20.0);
    scene::save(&project, "tansy", &placed).unwrap();
    tick();
    assert!(anim_tool::scene_apply(&project, "tansy").is_err());
    let part = || {
        std::fs::metadata(character.join("parts/arm.png"))
            .unwrap()
            .modified()
            .unwrap()
    };
    let drawn = part();
    tick();
    assert!(anim_tool::scene_apply(&project, "tansy").is_err());
    assert_eq!(part(), drawn, "nothing drawn again");
    assert_eq!(image(), taken);

    // The body fixed by hand: the next apply gives it the moved arm (its old box goes).
    let pieces = bad["pieces"].as_array_mut().unwrap();
    pieces.retain(|p| p["name"] != "junk");
    fsutil::write_json(&body_path, &bad).unwrap();
    anim_tool::scene_apply(&project, "tansy").unwrap();
    let body: Value = fsutil::read_json(&body_path).unwrap();
    let arm = body["pieces"]
        .as_array()
        .unwrap()
        .iter()
        .find(|p| p["name"] == "arm")
        .unwrap();
    assert_ne!(
        arm.get("box"),
        Some(&json!([1, 2, 3, 4])),
        "the body took the moved arm"
    );
    assert_eq!(pictures(), 2);
}

/// A scene piece whose picture is its own part file (parts drawn in place, then listed in the
/// scene) is moved once: applying again changes nothing, and a save that still points at the part
/// file (one from before the apply) doesn't move it again.
#[test]
fn scene_piece_on_its_own_part_is_placed_once() {
    use daichi_engine::rig::png::{self, Bitmap};
    use daichi_engine::{anim_tool, scene};

    let dir = tempfile::tempdir().unwrap();
    let project =
        daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
            .unwrap();
    anim::create(&project, "tansy", "blob", None, None).unwrap();
    let character = dir.path().join(".daichi/characters/tansy");
    let part = character.join("parts/arm.png");
    // A 40 px square, in place on the canvas.
    let (w, h) = (256u32, 256u32);
    let mut img = Bitmap {
        width: w,
        height: h,
        data: vec![0; (w * h * 4) as usize],
    };
    for y in 100..140 {
        for x in 120..160 {
            let i = ((y * w + x) * 4) as usize;
            img.data[i..i + 4].copy_from_slice(&[200, 80, 40, 255]);
        }
    }
    png::write(&part, &img).unwrap();
    // Left, top, right, bottom of what is drawn.
    let drawn = || {
        let pic = png::read(&part).unwrap();
        let mut at = [i64::MAX, i64::MAX, i64::MIN, i64::MIN];
        for y in 0..pic.height {
            for x in 0..pic.width {
                if pic.data[((y * pic.width + x) * 4 + 3) as usize] > 127 {
                    let (x, y) = (i64::from(x), i64::from(y));
                    at = [at[0].min(x), at[1].min(y), at[2].max(x), at[3].max(y)];
                }
            }
        }
        at
    };
    let on_part = scene::Scene {
        canvas: Some([f64::from(w), f64::from(h)]),
        pieces: vec![scene::ScenePiece {
            name: "arm".into(),
            joint: Some("root".into()),
            image: Some("parts/arm.png".into()),
            x: Some(f64::from(w) / 2.0 - 18.0),
            y: Some(f64::from(h) / 2.0 + 9.0),
            scale: Some(1.0),
            ..scene::ScenePiece::default()
        }],
        ..scene::Scene::default()
    };
    let image = || {
        let s = scene::read(&project, "tansy").unwrap().unwrap();
        s.pieces[0].image.clone().unwrap()
    };

    scene::save(&project, "tansy", &on_part).unwrap();
    for _ in 0..3 {
        // Each write gets its own time, as the watcher's applies do.
        std::thread::sleep(std::time::Duration::from_millis(5));
        anim_tool::scene_apply(&project, "tansy").unwrap();
    }
    assert_eq!(drawn(), [102, 109, 141, 148], "moved by (-18, +9), once");
    let kept = image();
    assert_ne!(kept, "parts/arm.png", "the scene holds its own copy");

    scene::save(&project, "tansy", &on_part).unwrap();
    for _ in 0..2 {
        std::thread::sleep(std::time::Duration::from_millis(5));
        anim_tool::scene_apply(&project, "tansy").unwrap();
    }
    assert_eq!(
        drawn(),
        [102, 109, 141, 148],
        "an old save doesn't move it again"
    );
    assert_eq!(image(), kept);
}

#[test]
fn bake_tracks_masks_and_does_not_publish_after_cancellation() {
    use daichi_engine::{anim_tool, game_rig};
    if !anim_tool::available() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let project =
        daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
            .unwrap();
    anim::create(&project, "wren", "blob", None, None).unwrap();
    let character = project.meta_dir().join("characters/wren");
    let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../cli/tests/fixtures/wren");
    let mut body: Value = fsutil::read_json(&src.join("body.json")).unwrap();
    body["pieces"][1]["tint"] = json!("masks/face.png");
    std::fs::create_dir_all(character.join("masks")).unwrap();
    std::fs::create_dir_all(character.join("parts")).unwrap();
    for file in ["body.png", "face.png"] {
        std::fs::copy(
            src.join("parts").join(file),
            character.join("parts").join(file),
        )
        .unwrap();
    }
    let mask = character.join("masks/face.png");
    std::fs::copy(src.join("parts/face.png"), &mask).unwrap();
    fsutil::write_json(&character.join("body.json"), &body).unwrap();
    characters::register(&project, "wren").unwrap();
    let path = game_rig::path(&project, "wren");
    let before = std::fs::read(&path).unwrap();
    let rig: Value = serde_json::from_slice(&before).unwrap();
    assert!(rig["atlas"]["regions"]["masks/face.png"].is_array());
    assert_eq!(
        characters::game_copy(&project, "wren"),
        Some(game_rig::GameCopy::Current)
    );
    std::fs::copy(src.join("parts/body.png"), &mask).unwrap();
    assert_eq!(
        characters::game_copy(&project, "wren"),
        Some(game_rig::GameCopy::Behind)
    );
    let active = std::cell::Cell::new(0);
    let _ = anim_tool::rebake_if_needed(&project, "wren", || {
        active.set(active.get() + 1);
        active.get() <= 2
    });
    assert!(active.get() > 2);
    assert_eq!(std::fs::read(&path).unwrap(), before);
    characters::unregister(&project, "wren").unwrap();
    assert!(
        anim_tool::rebake_if_needed(&project, "wren", || true)
            .unwrap()
            .is_none()
    );
    assert!(!path.exists());
}
