//! Study (`docs/plans/study.md`) on a throwaway daemon: a studied game's card, page and things
//! come from its folder, and a file the agent adds shows without asking again.
#![cfg(unix)]

use std::sync::Arc;
use std::time::{Duration, Instant};

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use serde_json::{Value, json};

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Result<Value, String> {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon.dispatch(request).await.map_err(|e| e.message)
}

#[tokio::test(flavor = "multi_thread")]
async fn a_studied_game_shows_its_page_and_everything_it_has() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    std::fs::create_dir_all(&root).unwrap();
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);
    let summary = call(
        &daemon,
        "project.init",
        json!({ "path": root.display().to_string(), "name": "Frost" }),
    )
    .await
    .unwrap();
    let project = summary["id"].as_str().unwrap().to_owned();

    // A game the agent brought in itself (no `source.json`) and started studying.
    let game = root.join(".daichi/reference/rocks");
    for (file, body) in [
        ("shots/01-home.jpg", "jpg"),
        ("notes.md", "# Rocks\n\nHats for stars.\n"),
        (
            "study/game.json",
            r#"{ "pitch": "Hats for rocks.", "now": "Reading the shop" }"#,
        ),
        (
            "study/economy.json",
            r#"{ "summary": "Stars earned, gems bought.",
                 "blocks": [ { "type": "rows", "rows": [ { "key": "Hat", "text": 200 } ] } ] }"#,
        ),
    ] {
        let path = game.join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    }

    let study = daemon
        .snapshot(&format!("project/{project}/study"))
        .await
        .unwrap();
    assert_eq!(study["games"][0]["id"], "rocks", "{study:#}");
    assert_eq!(study["games"][0]["now"], "Reading the shop");
    assert_eq!(study["areas"].as_array().unwrap().len(), 9);

    let page = call(
        &daemon,
        "study.page",
        json!({ "project": project, "game": "rocks" }),
    )
    .await
    .unwrap();
    assert_eq!(page["head"]["pitch"], "Hats for rocks.");
    let economy = page["areas"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["id"] == "economy")
        .unwrap();
    assert_eq!(economy["blocks"][0]["rows"][0]["text"], "200");
    assert_eq!(page["picks"].as_array().unwrap().len(), 9);

    let items = |kind: &'static str| {
        let daemon = Arc::clone(&daemon);
        let project = project.clone();
        async move {
            call(
                &daemon,
                "study.items",
                json!({ "project": project, "game": "rocks", "kind": kind }),
            )
            .await
            .unwrap()
        }
    };
    assert_eq!(items("screen").await["total"], 1);
    assert_eq!(items("doc").await["items"][0]["title"], "Rocks");

    // The agent saves another screenshot: Study finds it on its own.
    std::fs::write(game.join("shots/02-shop.jpg"), "jpg").unwrap();
    let started = Instant::now();
    while items("screen").await["total"] != 2 {
        assert!(
            started.elapsed() < Duration::from_secs(20),
            "the new screenshot never showed"
        );
        tokio::time::sleep(Duration::from_millis(200)).await;
    }

    // Skip / Idea / Copy per area comes back as the rows.
    let rows = call(
        &daemon,
        "intake.pick",
        json!({ "project": project, "source": "rocks", "area": "economy", "pick": "idea" }),
    )
    .await
    .unwrap();
    let economy = rows
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["area"] == "economy")
        .unwrap();
    assert_eq!(economy["pick"], "idea");
}
