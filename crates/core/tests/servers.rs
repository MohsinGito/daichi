//! The game's servers, as the app hears of them.
#![cfg(unix)]

use std::sync::Arc;
use std::time::Duration;

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use serde_json::{Value, json};

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Value {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon.dispatch(request).await.unwrap()
}

/// A server that ends at once says its last words and that it ended in the same moment, from three
/// places. Whichever is ready last, the app is left with the end.
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn the_app_is_left_with_how_a_server_ended() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);
    let root = dir.path().join("game");
    std::fs::create_dir_all(&root).unwrap();
    let game = call(
        &daemon,
        "project.init",
        json!({ "path": root, "name": "Yard" }),
    )
    .await;
    let file = root.join(".daichi/project.json");
    let mut own: Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
    let server = |n: u16| {
        let end = json!({ "cmd": "echo no $PORT; echo way >&2; exit 1", "port": 45900 + n });
        (n.to_string(), end)
    };
    own["run"] = (0..40).map(server).collect();
    std::fs::write(&file, own.to_string()).unwrap();

    let topic = format!("project/{}/procs", game["id"].as_str().unwrap());
    let (mut rx, mut seen) = daemon.hub.subscribe(&topic);
    for name in 0..40 {
        let params = json!({ "project": game["id"], "name": name.to_string() });
        call(&daemon, "proc.start", params).await;
    }
    // What a window shows: every state newer than the one it has.
    let mut last = Value::Null;
    while let Ok(event) = tokio::time::timeout(Duration::from_secs(2), rx.recv()).await {
        if let Ok(event) = event
            && event.seq > seen
        {
            seen = event.seq;
            last = event.data.clone();
        }
    }
    let states: Vec<_> = last
        .as_array()
        .unwrap()
        .iter()
        .map(|p| &p["status"])
        .collect();
    assert_eq!(states, vec!["failed"; 40]);
}
