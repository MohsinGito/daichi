//! "Make it a config" (doc 25 A7) on a throwaway daemon: a computed value becomes a config knob plus
//! the code that reads it from the game's loader, and one undo takes both back.

use std::sync::Arc;
use std::time::Duration;

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use serde_json::{Value, json};

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Result<Value, String> {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon.dispatch(request).await.map_err(|e| e.message)
}

const LEVEL: &str = r#"export class Level extends Phaser.Scene {
  create() {
    this.add.image(this.scale.width / 2, 288, "dino");
  }
}
"#;

/// A game of these files, open in a daemon of its own.
async fn open(files: &[(&str, &str)]) -> (tempfile::TempDir, Arc<Daemon>, String) {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    for (file, text) in files {
        let path = root.join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);
    let summary = call(
        &daemon,
        "project.init",
        json!({ "path": root.display().to_string(), "name": "Dino" }),
    )
    .await
    .unwrap();
    let project = summary["id"].as_str().unwrap().to_owned();
    (dir, daemon, project)
}

#[tokio::test(flavor = "multi_thread")]
async fn a_computed_value_becomes_a_config_in_one_undo_step() {
    let (dir, daemon, project) = open(&[
        ("package.json", r#"{ "dependencies": { "phaser": "4" } }"#),
        ("src/scenes/Level.ts", LEVEL),
    ])
    .await;
    let root = dir.path().join("game");
    let level = root.join("src/scenes/Level.ts");

    let out = call(
        &daemon,
        "code.rewrite",
        json!({ "project": project, "site": "src/scenes/Level.ts:3:14", "prop": "x",
                "value": 640, "config": "level", "path": "dino.x" }),
    )
    .await
    .unwrap();
    assert_eq!(out["was"], "this.scale.width / 2");
    assert_eq!(out["config"], "/src/tuning/level.tuning.json");
    // The code reads the knob from the game's own loader, which it now has.
    let text = std::fs::read_to_string(&level).unwrap();
    assert!(text.contains(r#"this.add.image(content.config("level").dino.x, 288, "dino")"#));
    assert!(
        text.contains(r#"import { content } from "../content-loader""#),
        "{text}"
    );
    assert!(root.join("src/content-loader/index.ts").is_file());
    let knobs = root.join("src/tuning/level.tuning.json");
    let mut waited = 0;
    while !knobs.is_file() {
        assert!(waited < 40, "the config was never written");
        tokio::time::sleep(Duration::from_millis(50)).await;
        waited += 1;
    }
    let knobs: Value = serde_json::from_str(&std::fs::read_to_string(&knobs).unwrap()).unwrap();
    assert_eq!(knobs["values"], json!({ "dino": { "x": 640 } }));

    call(&daemon, "content.undo", json!({ "project": project }))
        .await
        .unwrap();
    assert_eq!(std::fs::read_to_string(&level).unwrap(), LEVEL);
    let doc = call(
        &daemon,
        "content.get",
        json!({ "project": project, "file": "/src/tuning/level.tuning.json" }),
    )
    .await
    .unwrap();
    assert_eq!(doc["value"], json!({}));
    daemon.shutdown();
}

/// An engine without a content loader: the code reads the tuning file itself.
#[tokio::test(flavor = "multi_thread")]
async fn a_config_in_a_game_without_a_content_loader() {
    let (dir, daemon, project) = open(&[
        ("package.json", r#"{ "devDependencies": { "vite": "8" } }"#),
        (".daichi/engine/engine.json", r#"{ "id": "mine" }"#),
        (
            ".daichi/engine/code.json",
            r#"{ "make": ["add.image(x, y)"] }"#,
        ),
        ("src/scenes/Level.ts", LEVEL),
    ])
    .await;
    let out = call(
        &daemon,
        "code.rewrite",
        json!({ "project": project, "site": "src/scenes/Level.ts:3:14", "prop": "x",
                "value": 640, "config": "level", "path": "dino.x" }),
    )
    .await
    .unwrap();
    assert_eq!(out["wrote"], "levelTuning.dino.x");
    let root = dir.path().join("game");
    let text = std::fs::read_to_string(root.join("src/scenes/Level.ts")).unwrap();
    assert!(
        text.starts_with(r#"import { values as levelTuning } from "../tuning/level.tuning.json";"#),
        "{text}"
    );
    assert!(!root.join("src/content-loader").exists());
    daemon.shutdown();
}
