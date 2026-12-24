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

/// The name and engine of each game in the list the user opens from.
async fn recent(daemon: &Arc<Daemon>) -> Value {
    let state = daemon.snapshot("projects").await.unwrap();
    let games = state["recent"].as_array().unwrap();
    games
        .iter()
        .map(|game| json!([game["name"], game["engine"]]))
        .collect()
}

#[tokio::test(flavor = "multi_thread")]
async fn the_next_game_gets_the_engine_of_the_last_one() {
    let dir = tempfile::tempdir().unwrap();
    let daemon = daemon(dir.path());
    let folder = |name: &str| {
        let root = dir.path().join(name);
        std::fs::create_dir_all(&root).unwrap();
        root
    };
    // Nothing chosen yet: the list says so, and says otherwise the moment there is an engine.
    let first = folder("first");
    let params = json!({ "path": first, "name": "First" });
    let summary = call(&daemon, "project.init", params).await;
    assert_eq!(recent(&daemon).await, json!([["First", "no engine yet"]]));
    // Its folder comes, and at the end goes, as a whole.
    let pack = folder("pack");
    std::fs::write(
        pack.join("engine.json"),
        r#"{ "id": "odd", "label": "Odd Engine", "can": ["pause"] }"#,
    )
    .unwrap();
    std::fs::rename(&pack, first.join(".daichi/engine")).unwrap();
    assert_eq!(recent(&daemon).await, json!([["First", "Odd Engine"]]));
    until(async || {
        let state = daemon.snapshot("projects").await.unwrap();
        (state["open"][0]["config"]["engine"] == "odd").then_some(())
    })
    .await;
    let project = json!({ "project": summary["id"] });

    // A new game starts with it.
    let second = folder("second");
    let list = call(&daemon, "engine.list", json!({ "path": second })).await;
    assert_eq!(list["engine"]["id"], "");
    let choice = list["choices"].as_array().unwrap().last().unwrap().clone();
    assert_eq!(
        (&choice["label"], &choice["from"]),
        (&json!("Odd Engine"), &json!("First"))
    );
    let params = json!({ "path": second, "name": "Second", "engine": choice["pick"] });
    let made = call(&daemon, "project.init", params).await;
    assert_eq!(made["engine"]["from"], "First");
    assert_eq!(made["engine"]["can"], json!(["pause"]));

    // The first game changes its engine, and goes back.
    let params = json!({ "project": summary["id"], "pick": "phaser" });
    let changed = call(&daemon, "engine.use", params).await;
    assert_eq!(changed["engine"]["id"], "phaser");
    let list = call(&daemon, "engine.list", json!({ "path": first })).await;
    assert_eq!(list["before"]["label"], "Odd Engine");
    let same = call(&daemon, "engine.back", project).await;
    assert_eq!(same["engine"]["label"], "Odd Engine");
    // What the watcher makes of all that is the same.
    tokio::time::sleep(Duration::from_millis(900)).await;
    let state = daemon.snapshot("projects").await.unwrap();
    let labels: Vec<_> = state["open"].as_array().unwrap().iter().collect();
    assert!(
        labels.iter().all(|p| p["engine"]["label"] == "Odd Engine"),
        "{labels:#?}"
    );

    std::fs::rename(first.join(".daichi/engine"), &pack).unwrap();
    let topic = format!("project/{}", summary["id"].as_str().unwrap());
    until(async || {
        let project = daemon.snapshot(&topic).await.unwrap();
        (project["engine"]["can"] == json!([])).then_some(())
    })
    .await;
}

#[cfg(unix)]
#[tokio::test(flavor = "multi_thread")]
async fn an_agent_teaches_an_engine() {
    let dir = tempfile::tempdir().unwrap();
    let daemon = daemon(dir.path());
    let fake = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/fake-claude-engine.sh");
    let mut settings = call(&daemon, "settings.get", json!({})).await;
    settings["harnessPaths"] = json!({ "claude-code": fake });
    call(&daemon, "settings.set", json!({ "settings": settings })).await;
    let root = game(
        dir.path(),
        &json!({ "name": "Odd", "engine": "Odd Engine" }),
    );
    let summary = call(&daemon, "project.open", json!({ "path": root })).await;
    assert_eq!(summary["engine"]["can"], json!([]));

    // What **Teach it** starts.
    let request = json!({ "section": "play", "job": "engine", "targets": [], "task": "",
        "attachments": [], "checklist": [] });
    let params = json!({ "project": summary["id"], "title": "Teach Daichi", "request": request });
    let session = call(&daemon, "session.start", params).await;
    let topic = format!("project/{}/sessions", summary["id"].as_str().unwrap());
    until(async || {
        let list = daemon.snapshot(&topic).await.unwrap();
        (list[0]["id"] == session["id"] && list[0]["status"] == "done").then_some(())
    })
    .await;
    let brief = std::fs::read_to_string(root.join(".teach-brief.txt")).unwrap();
    assert!(brief.contains("daichi-bring-engine"), "{brief}");
    assert!(brief.contains("Odd (Odd Engine)"), "{brief}");
    assert!(
        root.join(".daichi/local/agents/skills/daichi-bring-engine/SKILL.md")
            .is_file()
    );

    // The app has it without opening the game again.
    let topic = format!("project/{}", summary["id"].as_str().unwrap());
    until(async || {
        let project = daemon.snapshot(&topic).await.unwrap();
        (project["engine"]["can"] == json!(["pause", "scenario"])).then_some(())
    })
    .await;
    daemon.shutdown();
}
