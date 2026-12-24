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

#[tokio::test(flavor = "multi_thread")]
async fn a_computed_value_becomes_a_config_in_one_undo_step() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    std::fs::create_dir_all(root.join("src/scenes")).unwrap();
    std::fs::write(
        root.join("package.json"),
        r#"{ "dependencies": { "phaser": "4" } }"#,
    )
    .unwrap();
    let level = root.join("src/scenes/Level.ts");
    std::fs::write(&level, LEVEL).unwrap();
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

    let out = call(
        &daemon,
        "code.rewrite",
        json!({ "project": project, "site": "src/scenes/Level.ts:3:14", "prop": "x",
                "code": { "ctorArg": 0 }, "value": 640, "config": "level", "path": "dino.x" }),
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
