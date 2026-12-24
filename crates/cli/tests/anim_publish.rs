//! Hold the real Node helper after it writes its draft. No timing assumptions about packing.
#![cfg(unix)]

use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use daichi_engine::{anim, game_rig};
use daichi_project::{Project, init};
use serde_json::{Value, json};

const WRAPPER: &str = r#"#!/bin/sh
set -eu
if ! mkdir "$GATE/in-use"; then
  touch "$GATE/overlap"
  exit 1
fi
trap 'rmdir "$GATE/in-use"' EXIT
"$REAL_NODE" "$@"
if mkdir "$GATE/ready" 2>/dev/null; then
  n=0
  while [ ! -f "$GATE/release" ]; do
    n=$((n+1))
    [ "$n" -lt 1000 ] || exit 1
    sleep 0.02
  done
fi
"#;

fn setup(dir: &Path) -> Project {
    setup_on(dir, "phaser")
}

fn setup_on(dir: &Path, engine: &str) -> Project {
    let options = init::InitOptions {
        engine: Some(engine.into()),
        ..Default::default()
    };
    let project = init::init(dir, options).unwrap();
    anim::create(&project, "wren", "blob", None, None).unwrap();
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/wren");
    let dest = dir.join(".daichi/characters/wren");
    std::fs::create_dir_all(dest.join("parts")).unwrap();
    for file in ["body.json", "parts/body.png", "parts/face.png"] {
        std::fs::copy(src.join(file), dest.join(file)).unwrap();
    }
    set_length(&project, 80);
    let wrapper = dir.join("node");
    std::fs::write(&wrapper, WRAPPER).unwrap();
    std::fs::set_permissions(&wrapper, std::fs::Permissions::from_mode(0o755)).unwrap();
    project
}

fn set_length(project: &Project, length: u32) {
    let data = json!({"name":"idle","kind":"loop","fps":30,"length":length,
        "poses":[{"at":0},{"at":length/2,"hip":{"y":2}}]});
    anim::save_move(project, "wren", "idle", &data, None).unwrap();
}

fn start(root: &Path, node: &Path) -> Child {
    let mut paths = vec![root.to_owned()];
    paths.extend(std::env::split_paths(&std::env::var_os("PATH").unwrap()));
    Command::new(env!("CARGO_BIN_EXE_daichi"))
        .args(["anim", "bake", "wren", "--json", "-C"])
        .arg(root)
        .env("REAL_NODE", node)
        .env("GATE", root)
        .env("PATH", std::env::join_paths(paths).unwrap())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap()
}

fn wait_for_draft(root: &Path, child: &mut Child) {
    let deadline = Instant::now() + Duration::from_secs(15);
    while !root.join("ready").exists() {
        assert!(
            child.try_wait().unwrap().is_none(),
            "worker exited before writing the draft"
        );
        assert!(Instant::now() < deadline, "no draft");
        std::thread::sleep(Duration::from_millis(10));
    }
}

fn finish(child: Child) -> Value {
    let out = child.wait_with_output().unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    serde_json::from_slice(&out.stdout).unwrap()
}

fn node() -> Option<PathBuf> {
    which::which("node").ok()
}

#[test]
fn late_edit_cannot_stamp_a_stale_move_as_current() {
    let Some(node) = node() else { return };
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let project = setup(root);
    let mut child = start(root, &node);
    wait_for_draft(root, &mut child);
    set_length(&project, 100);
    std::fs::write(root.join("release"), "").unwrap();
    let report = finish(child);
    let file = root.join(report["path"].as_str().unwrap());
    let rig: Value = daichi_project::fsutil::read_json(&file).unwrap();
    assert_eq!(
        rig["daichi"]["source"],
        game_rig::source_fingerprint(&project, "wren")
    );
    assert_eq!(rig["moves"]["idle"]["length"], 3.3333);
    let before = std::fs::read(&file).unwrap();
    finish(start(root, &node));
    assert_eq!(before, std::fs::read(file).unwrap());
}

#[test]
fn an_edit_reverted_while_node_reads_cannot_mix_revisions() {
    let Some(node) = node() else { return };
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let project = setup(root);
    let idle = root.join(".daichi/characters/wren/moves/idle.move.json");
    std::fs::copy(&idle, root.join("original")).unwrap();
    set_length(&project, 100);
    std::fs::copy(&idle, root.join("transient")).unwrap();
    std::fs::copy(root.join("original"), idle).unwrap();
    let during = WRAPPER.replace(
        r#""$REAL_NODE" "$@""#,
        r#"idle="$GATE/.daichi/characters/wren/moves/idle.move.json"
cp "$GATE/transient" "$idle"
"$REAL_NODE" "$@"
cp "$GATE/original" "$idle""#,
    );
    std::fs::write(root.join("node"), during).unwrap();
    std::fs::write(root.join("release"), "").unwrap();
    let result = finish(start(root, &node));
    let path = root.join(result["path"].as_str().unwrap());
    let rig: Value = daichi_project::fsutil::read_json(&path).unwrap();
    assert_eq!(rig["moves"]["idle"]["length"], 2.6667);
    assert_eq!(
        game_rig::compare(&project, "wren", &path),
        Some(game_rig::GameCopy::Current)
    );
}

#[test]
fn same_character_has_one_writer_across_cli_processes() {
    let Some(node) = node() else { return };
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let _project = setup(root);
    let mut first = start(root, &node);
    wait_for_draft(root, &mut first);
    let mut second = start(root, &node);
    let deadline = Instant::now() + Duration::from_millis(500);
    while Instant::now() < deadline && second.try_wait().unwrap().is_none() {
        std::thread::sleep(Duration::from_millis(10));
    }
    std::fs::write(root.join("release"), "").unwrap();
    let result = finish(first);
    assert!(!root.join("overlap").exists());
    assert_eq!(finish(second), result);
}

#[test]
fn worker_failure_keeps_last_game_copy_and_releases_writer() {
    let Some(node) = node() else { return };
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let project = setup(root);
    std::fs::write(root.join("release"), "").unwrap();
    let report = finish(start(root, &node));
    let path = root.join(report["path"].as_str().unwrap());
    let before = std::fs::read(&path).unwrap();
    set_length(&project, 100);
    let worker = root.join("node");
    let broken = WRAPPER.replace(
        "\"$REAL_NODE\" \"$@\"",
        "\"$REAL_NODE\" \"$@\" >/dev/null\necho '{}'",
    );
    std::fs::write(&worker, broken).unwrap();
    let output = start(root, &node).wait_with_output().unwrap();
    assert!(!output.status.success());
    assert_eq!(std::fs::read(&path).unwrap(), before);
    // The helper can also report success with a damaged draft that still has the marker.
    let damaged = WRAPPER.replace(
        r#""$REAL_NODE" "$@""#,
        r#""$REAL_NODE" "$@"
for draft in "$GATE"/src/characters/.rig-*.daichi-tmp; do
  printf '%s' '{"atlas":"@daichi-atlas@",' > "$draft"
done"#,
    );
    std::fs::write(&worker, damaged).unwrap();
    let output = start(root, &node).wait_with_output().unwrap();
    assert!(!output.status.success(), "published a truncated draft");
    assert_eq!(std::fs::read(&path).unwrap(), before);
    assert!(
        std::fs::read_dir(path.parent().unwrap())
            .unwrap()
            .flatten()
            .all(|e| !e.file_name().to_string_lossy().ends_with(".daichi-tmp"))
    );
    std::fs::write(worker, WRAPPER).unwrap();
    finish(start(root, &node));
    assert_ne!(std::fs::read(path).unwrap(), before);
}

#[test]
fn unrelated_projects_do_not_wait_for_the_same_character() {
    let Some(node) = node() else { return };
    let one = tempfile::tempdir().unwrap();
    let two = tempfile::tempdir().unwrap();
    setup(one.path());
    setup(two.path());
    let mut first = start(one.path(), &node);
    wait_for_draft(one.path(), &mut first);
    let mut second = start(two.path(), &node);
    wait_for_draft(two.path(), &mut second);
    for dir in [&one, &two] {
        std::fs::write(dir.path().join("release"), "").unwrap();
    }
    assert_eq!(finish(first), finish(second));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn watcher_and_two_cli_bakes_converge_on_last_edit() {
    use daichi_core::{Config, daemon::Daemon, rpc::Request};
    let Some(node) = node() else { return };
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("game");
    std::fs::create_dir(&root).unwrap();
    let project = setup(&root);
    daichi_engine::characters::register(&project, "wren").unwrap();
    let rig = game_rig::path(&project, "wren");
    let data = dir.path().join("data");
    let daemon = Daemon::new(
        Config::from_lookup(|key| (key == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap(),
    );
    let open: Request =
        serde_json::from_value(json!({"method":"project.open","params":{"path":root}})).unwrap();
    let summary = daemon.dispatch(open).await.unwrap();
    let mut first = start(&root, &node);
    wait_for_draft(&root, &mut first);
    let second = start(&root, &node);
    for len in 81..=100 {
        set_length(&project, len);
    }
    // Hold the writer past the watcher debounce. Readers still see the old complete rig.
    tokio::time::sleep(Duration::from_millis(2100)).await;
    let read = || -> Value { daichi_project::fsutil::read_json(&rig).unwrap() };
    assert_eq!(read()["moves"]["idle"]["length"], 2.6667);
    std::fs::write(root.join("release"), "").unwrap();
    let building = tokio::task::spawn_blocking(move || (finish(first), finish(second)));
    while !building.is_finished() {
        assert!(read()["moves"]["idle"].is_object());
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    let (a, b) = building.await.unwrap();
    assert_eq!(a, b);
    assert_eq!(read()["moves"]["idle"]["length"], 3.3333);
    assert_eq!(
        game_rig::compare(&project, "wren", &rig),
        Some(game_rig::GameCopy::Current)
    );
    // Confirm live updates keep working after the contention has cleared.
    set_length(&project, 120);
    let deadline = Instant::now() + Duration::from_secs(20);
    while read()["moves"]["idle"]["length"].as_f64() != Some(4.0) {
        assert!(
            Instant::now() < deadline,
            "watcher never published the next edit"
        );
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let close: Request = serde_json::from_value(
        json!({"method":"project.close","params":{"project":summary["id"]}}),
    )
    .unwrap();
    daemon.dispatch(close).await.unwrap();
    daemon.shutdown();
}

/// An engine without a character player: the pictures follow the character's moves.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_watcher_makes_the_pictures_again() {
    use daichi_core::{Config, daemon::Daemon, rpc::Request};
    if node().is_none() {
        return;
    }
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("game");
    std::fs::create_dir(&root).unwrap();
    let project = setup_on(&root, "paper");
    let entry = daichi_engine::characters::register(&project, "wren").unwrap();
    let sheet = root.join(entry.shipped_path.unwrap());
    let shown = || -> usize {
        let sheet: Value = daichi_project::fsutil::read_json(&sheet).unwrap();
        sheet["moves"]["idle"]["frames"].as_array().unwrap().len()
    };
    // 80 frames at 30 a second, 24 pictures a second.
    assert_eq!(shown(), 64);
    let data = dir.path().join("data");
    let daemon = Daemon::new(
        Config::from_lookup(|key| (key == "DAICHI_DATA_DIR").then(|| data.display().to_string()))
            .unwrap(),
    );
    let open: Request =
        serde_json::from_value(json!({"method":"project.open","params":{"path":root}})).unwrap();
    daemon.dispatch(open).await.unwrap();
    set_length(&project, 120);
    let deadline = Instant::now() + Duration::from_secs(20);
    while shown() != 96 {
        assert!(
            Instant::now() < deadline,
            "the pictures never followed the edit"
        );
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    daemon.shutdown();
}
