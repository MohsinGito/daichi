//! The Configs tab's daemon side (doc 18) on a throwaway daemon: the `configs` topic,
//! presets and "Knobs for this".

use std::sync::Arc;

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use serde_json::{Value, json};

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Result<Value, String> {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon.dispatch(request).await.map_err(|e| e.message)
}

#[tokio::test]
#[allow(clippy::too_many_lines)]
async fn configs_topic_presets_and_knobs_for() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    std::fs::create_dir_all(root.join("src")).unwrap();
    std::fs::write(
        root.join("src/player.tuning.json"),
        r#"{ "id": "player", "name": "Player",
             "values": { "jump": { "height": 420 }, "maxHp": 5 },
             "knobs": { "jump.height": { "says": "How high.", "min": 200, "max": 800, "key": true } },
             "presets": { "Easy": { "maxHp": 8 } } }"#,
    )
    .unwrap();
    std::fs::write(
        root.join("src/hero.ts"),
        "const h = content.config(\"player\").jump.height;\n",
    )
    .unwrap();
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);
    let summary = call(
        &daemon,
        "project.init",
        json!({ "path": root.display().to_string(), "name": "Hop" }),
    )
    .await
    .unwrap();
    let project = summary["id"].as_str().unwrap().to_owned();

    let state = daemon
        .snapshot(&format!("project/{project}/configs"))
        .await
        .unwrap();
    let knobs = &state["files"][0]["knobs"];
    assert_eq!(knobs[0]["path"], "jump.height");
    assert_eq!(knobs[0]["key"], true);
    assert_eq!(knobs[1]["needsWords"], true);

    call(
        &daemon,
        "config.preset",
        json!({ "project": project, "config": "player", "name": "Easy" }),
    )
    .await
    .unwrap();
    let doc = call(
        &daemon,
        "content.get",
        json!({ "project": project, "file": "/src/player.tuning.json" }),
    )
    .await
    .unwrap();
    assert_eq!(doc["value"]["values"]["maxHp"], 8);

    let reads = call(
        &daemon,
        "config.knobsFor",
        json!({ "project": project, "code": "src/hero.ts:1" }),
    )
    .await
    .unwrap();
    assert_eq!(reads["reads"], json!(["player"]));
    // A place in one of the engine's own files: nobody knows what it reads.
    let place = json!({ "project": project, "code": "main.level#Hero" });
    let reads = call(&daemon, "config.knobsFor", place).await.unwrap();
    assert_eq!(reads["code"], json!([]));
    daemon.shutdown();
}

/// The topic names the very file a slider changes, and shows the change before it is saved.
#[tokio::test]
async fn a_sliders_change_shows_at_once() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    std::fs::create_dir_all(root.join("src")).unwrap();
    let path = root.join("src/hero.tuning.json");
    std::fs::write(
        &path,
        r#"{ "values": { "run": { "speed": 240 } }, "knobs": { "run.speed": { "name": "Run speed" } } }"#,
    )
    .unwrap();
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);
    let summary = call(
        &daemon,
        "project.init",
        json!({ "path": root.display().to_string(), "name": "Run" }),
    )
    .await
    .unwrap();
    let project = summary["id"].as_str().unwrap().to_owned();

    let topic = format!("project/{project}/configs");
    let state = daemon.snapshot(&topic).await.unwrap();
    let file = state["files"][0]["file"].as_str().unwrap().to_owned();
    assert_eq!(file, "/src/hero.tuning.json");
    call(
        &daemon,
        "content.patch",
        json!({ "project": project, "file": file, "draft": true,
                "ops": [{ "op": "replace", "path": "/values/run/speed", "value": 300 }] }),
    )
    .await
    .unwrap();
    let state = daemon.snapshot(&topic).await.unwrap();
    assert_eq!(state["files"][0]["file"], file.as_str());
    assert_eq!(state["files"][0]["knobs"][0]["value"], 300);
    daemon.shutdown();
}
