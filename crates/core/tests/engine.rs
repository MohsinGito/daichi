//! A game's engine on a throwaway daemon: any engine opens and runs, and one installed after the
//! game was opened is written in `project.json`.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use daichi_core::Config;
use daichi_core::daemon::Daemon;
use daichi_core::rpc::Request;
use serde_json::{Value, json};

async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Value {
    let request: Request =
        serde_json::from_value(json!({ "method": method, "params": params })).unwrap();
    daemon
        .dispatch(request)
        .await
        .map_err(|e| e.message)
        .unwrap()
}

fn daemon(dir: &Path) -> Arc<Daemon> {
    let data = dir.join("data");
    let config = Config::from_lookup(|k| match k {
        "DAICHI_DATA_DIR" => Some(data.display().to_string()),
        _ => None,
    })
    .unwrap();
    Daemon::new(config)
}

fn game(dir: &Path, project: &Value) -> PathBuf {
    let root = dir.join("game");
    std::fs::create_dir_all(root.join(".daichi")).unwrap();
    std::fs::write(root.join(".daichi/project.json"), project.to_string()).unwrap();
    root
}

/// Asks again until `found` answers something.
async fn until<T>(mut found: impl AsyncFnMut() -> Option<T>) -> T {
    for _ in 0..100 {
        if let Some(out) = found().await {
            return out;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    panic!("it never came");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_game_of_an_engine_nobody_heard_of_opens_and_runs() {
    let dir = tempfile::tempdir().unwrap();
    let daemon = daemon(dir.path());
    let run = |cmd: &str| json!({ "name": "Odd", "engine": "anything", "run": { "client": { "cmd": cmd, "port": 47_431 } } });
    let root = game(dir.path(), &run("echo first $PORT"));
    let summary = call(&daemon, "project.open", json!({ "path": root })).await;
    assert_eq!(summary["engine"]["label"], "anything");
    assert_eq!(summary["engine"]["can"], json!([]));

    let params = json!({ "project": summary["id"], "name": "client" });
    let said = async |line: &str| {
        until(async || {
            let list = call(&daemon, "proc.list", json!({ "project": summary["id"] })).await;
            let lines = list[0]["lines"].as_array().unwrap();
            lines.iter().any(|l| l == line).then_some(())
        })
        .await;
    };
    call(&daemon, "proc.start", params.clone()).await;
    said("first 47431").await;

    // Started again the moment the file changed: the new command runs.
    std::fs::write(
        root.join(".daichi/project.json"),
        run("echo second").to_string(),
    )
    .unwrap();
    call(&daemon, "proc.restart", params).await;
    said("second").await;
}

#[tokio::test(flavor = "multi_thread")]
async fn an_engine_installed_later_is_written_once() {
    let dir = tempfile::tempdir().unwrap();
    let daemon = daemon(dir.path());
    let root = game(dir.path(), &json!({ "name": "New" }));
    let open = async || call(&daemon, "project.open", json!({ "path": root })).await;
    assert_eq!(open().await["engine"]["id"], "");

    let install = |package: &str| {
        let text = json!({ "dependencies": { package: "1" }, "devDependencies": { "vite": "8" } });
        std::fs::write(root.join("package.json"), text.to_string()).unwrap();
    };
    install("phaser");
    let config = until(async || {
        let config = open().await["config"].clone();
        config["engine"].is_string().then_some(config)
    })
    .await;
    assert_eq!(config["engine"], "phaser");
    assert_eq!(
        config["run"]["client"],
        json!({ "vite": ".", "port": 5173 })
    );
    let on_disk = std::fs::read_to_string(root.join(".daichi/project.json")).unwrap();
    assert!(on_disk.contains("\"phaser\""), "{on_disk}");

    // From then on only `project.json` counts.
    install("three");
    tokio::time::sleep(Duration::from_millis(600)).await;
    assert_eq!(open().await["engine"]["id"], "phaser");
}
