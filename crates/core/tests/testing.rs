//! Testing end to end on a throwaway daemon with a fake agent CLI: Start writes the run and its
//! plan agent writes the tests; Run plays every test once, two at a time, and the fixes are then
//! planned by themselves; Run again starts nothing; the user can sort a problem; Start fixing
//! makes the one fix. Pause stops the test playing where it is, and Resume carries the same agent
//! on.
#![cfg(unix)]

use std::path::Path;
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

async fn run_of(daemon: &Arc<Daemon>, project: &str, run: &str) -> Value {
    let state = call(daemon, "tests.state", json!({ "project": project }))
        .await
        .unwrap();
    state["runs"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["id"] == run)
        .cloned()
        .unwrap()
}

async fn wait_for(
    daemon: &Arc<Daemon>,
    root: &Path,
    project: &str,
    run: &str,
    what: &str,
    ok: impl Fn(&Value) -> bool,
) -> Value {
    let started = Instant::now();
    loop {
        let r = run_of(daemon, project, run).await;
        if ok(&r) {
            return r;
        }
        assert!(
            started.elapsed() < Duration::from_secs(30),
            "timed out waiting for {what}: {r:#}\n{}",
            std::fs::read_to_string(root.join(".fake-log")).unwrap_or_default()
        );
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

fn status(t: &Value, job: &str) -> String {
    t[job]["status"].as_str().unwrap_or("").to_owned()
}

fn played(r: &Value) -> usize {
    r["tests"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|t| status(t, "play") == "done")
        .count()
}

fn sessions(root: &Path, task: &str) -> usize {
    std::fs::read_to_string(root.join(".fake-log"))
        .unwrap_or_default()
        .matches(task)
        .count()
}

fn play_sessions(root: &Path) -> usize {
    sessions(root, "Play one test of this game")
}

/// A throwaway daemon with the fake CLI, a game, and a run its plan agent has written:
/// `(dir, daemon, game root, project, run)`.
async fn planned_run() -> (
    tempfile::TempDir,
    Arc<Daemon>,
    std::path::PathBuf,
    String,
    String,
) {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("data");
    let root = dir.path().join("game");
    std::fs::create_dir_all(&root).unwrap();
    let config =
        Config::from_lookup(|k| (k == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap();
    let daemon = Daemon::new(config);

    let fake = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/fake-claude-testing.sh");
    let mut settings = call(&daemon, "settings.get", json!({})).await.unwrap();
    settings["harnessPaths"] = json!({ "claude-code": fake.display().to_string() });
    call(&daemon, "settings.set", json!({ "settings": settings }))
        .await
        .unwrap();
    let summary = call(
        &daemon,
        "project.init",
        json!({ "path": root.display().to_string(), "name": "Bakery" }),
    )
    .await
    .unwrap();
    let project = summary["id"].as_str().unwrap().to_owned();

    // Start: the run's folder with the user's words, and a plan agent that writes the tests.
    let started = call(
        &daemon,
        "tests.start",
        json!({ "project": project, "ask": "The whole game" }),
    )
    .await
    .unwrap();
    let run = started["id"].as_str().unwrap().to_owned();
    assert_eq!(started["ask"], "The whole game");
    wait_for(&daemon, &root, &project, &run, "the plan", |r| {
        r["plan"]["status"] == "done" && r["tests"].as_array().unwrap().len() == 3
    })
    .await;
    (dir, daemon, root, project, run)
}

#[tokio::test(flavor = "multi_thread")]
async fn plan_play_and_fix() {
    let (_dir, daemon, root, project, run) = planned_run().await;
    let r = run_of(&daemon, &project, &run).await;
    assert_eq!(r["tests"][1]["goal"], "Bugs");
    assert_eq!(played(&r), 0, "nothing plays before Run");

    // Run, two at a time: each test plays once, and the round ends by itself.
    call(
        &daemon,
        "tests.run",
        json!({ "project": project, "run": run, "parallel": 2 }),
    )
    .await
    .unwrap();
    let r = wait_for(&daemon, &root, &project, &run, "every test played", |r| {
        played(r) == 3 && r["going"].is_null()
    })
    .await;
    assert_eq!(play_sessions(&root), 3);
    let found = r["found"].as_array().unwrap();
    assert_eq!(found.len(), 1);
    assert_eq!(found[0]["test"], "02-shop");
    assert_eq!(found[0]["steps"], "1. Open the shop.");

    // Played through with a problem not sorted: the fixes are planned by themselves.
    let r = wait_for(&daemon, &root, &project, &run, "the fix plan", |r| {
        r["sort"]["status"] == "done" && r["fixes"].as_array().unwrap().len() == 1
    })
    .await;
    assert_eq!(r["found"][0]["sorted"], "bug");
    assert_eq!(r["found"][0]["fix"], "01-coins");
    assert_eq!(r["fixes"][0]["retest"], "02-shop");

    // Run again: every test is played, so nothing starts, and the fixes are not planned again.
    call(
        &daemon,
        "tests.run",
        json!({ "project": project, "run": run }),
    )
    .await
    .unwrap();
    let r = run_of(&daemon, &project, &run).await;
    assert!(r["going"].is_null(), "{r:#}");
    assert_eq!(play_sessions(&root), 3);
    assert_eq!(sessions(&root, "Plan the fixes for what testing found"), 1);

    // The user can sort a problem: meant to be, then a bug again.
    let found = r["found"][0]["id"].as_str().unwrap().to_owned();
    for sorted in ["meant to be", "bug"] {
        call(
            &daemon,
            "tests.sort",
            json!({ "project": project, "run": run, "found": found, "sorted": sorted }),
        )
        .await
        .unwrap();
    }
    let r = run_of(&daemon, &project, &run).await;
    assert_eq!(r["found"][0]["sorted"], "bug");
    assert_eq!(r["found"][0]["decided"], true);

    // Start fixing: one fix agent, for the one fix.
    call(
        &daemon,
        "tests.run",
        json!({ "project": project, "run": run, "job": "fix" }),
    )
    .await
    .unwrap();
    let r = wait_for(&daemon, &root, &project, &run, "the fix", |r| {
        r["found"][0]["status"] == "fixed" && r["going"].is_null()
    })
    .await;
    assert_eq!(r["fixes"][0]["session"]["status"], "done", "{r:#}");
    assert_eq!(sessions(&root, "Make one fix from the fix plan"), 1);
}

#[tokio::test(flavor = "multi_thread")]
async fn pause_and_resume() {
    let (_dir, daemon, root, project, run) = planned_run().await;
    std::fs::write(root.join(".hold"), "").unwrap();
    call(
        &daemon,
        "tests.run",
        json!({ "project": project, "run": run, "parallel": 1 }),
    )
    .await
    .unwrap();
    let r = wait_for(
        &daemon,
        &root,
        &project,
        &run,
        "the first test playing",
        |r| status(&r["tests"][0], "play") == "running",
    )
    .await;
    let first = r["tests"][0]["play"]["session"].clone();
    let started = Instant::now();
    while play_sessions(&root) == 0 {
        assert!(
            started.elapsed() < Duration::from_secs(30),
            "the agent never started playing"
        );
        tokio::time::sleep(Duration::from_millis(100)).await;
    }

    // Pause: the test playing stops where it is, and nothing new starts.
    call(
        &daemon,
        "tests.pause",
        json!({ "project": project, "run": run }),
    )
    .await
    .unwrap();
    let r = wait_for(&daemon, &root, &project, &run, "the pause", |r| {
        status(&r["tests"][0], "play") == "stopped"
    })
    .await;
    assert_eq!(r["going"]["paused"], true, "{r:#}");
    tokio::time::sleep(Duration::from_millis(500)).await;
    let r = run_of(&daemon, &project, &run).await;
    assert!(
        r["tests"][1]["play"].is_null() && r["tests"][2]["play"].is_null(),
        "{r:#}"
    );

    // Resume: the same agent carries on, then the rest play.
    std::fs::remove_file(root.join(".hold")).unwrap();
    call(
        &daemon,
        "tests.resume",
        json!({ "project": project, "run": run }),
    )
    .await
    .unwrap();
    let r = wait_for(&daemon, &root, &project, &run, "every test played", |r| {
        played(r) == 3 && r["going"].is_null()
    })
    .await;
    assert_eq!(r["tests"][0]["play"]["session"], first, "{r:#}");
    let log = std::fs::read_to_string(root.join(".fake-log")).unwrap();
    assert!(log.contains("Continue where you left off."), "{log}");
}
