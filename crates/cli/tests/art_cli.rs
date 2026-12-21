//! `daichi art …` and `daichi anim new` without the app: a request with references, its results
//! used into the game (a flat background keyed out), and a redraw that keeps the old version.
//! Starting a drawing needs the running app and is covered in `daichi-core`'s `art_codex`.

use std::path::Path;
use std::process::Command;

use daichi_project::init::{InitOptions, init};

fn daichi(root: &Path, args: &[&str]) -> (bool, String) {
    let out = Command::new(env!("CARGO_BIN_EXE_daichi"))
        .env("DAICHI_DATA_DIR", root.join("data"))
        .env("DAICHI_SESSION", "coding")
        .args(args)
        .arg("--project")
        .arg(root)
        .output()
        .unwrap();
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    (out.status.success(), text)
}

#[test]
fn a_shared_agent_gets_the_results_folder_instead_of_a_second_session() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    init(root, InitOptions::default()).unwrap();
    let mut settings = daichi_engine::settings::Settings::default();
    settings
        .agents
        .coding
        .clone_from(&settings.media.image.agent);
    settings.save(&root.join("data/settings.json")).unwrap();

    for (args, version) in [
        (
            &["art", "new", "gem", "--title", "Gem", "--prompt", "Blue"][..],
            1,
        ),
        (&["art", "redraw", "gem", "Green"][..], 2),
    ] {
        let (ok, out) = daichi(root, args);
        assert!(ok, "{out}");
        assert!(
            out.contains(&format!(".daichi/art/gem/results/v{version}/")),
            "{out}"
        );
        assert!(!out.contains("daichi art start"), "{out}");
    }
}

#[test]
fn a_request_with_references_is_used_and_redrawn() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    init(root, InitOptions::default()).unwrap();
    // An opaque PNG (the fixture's master is RGBA; any PNG works as a reference).
    let reference =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/wren/parts/body.png");
    let (ok, out) = daichi(
        root,
        &[
            "art",
            "new",
            "icons/gem",
            "--title",
            "Gem icon",
            "--size",
            "256x256",
            "--prompt",
            "A faceted blue gem.\n\nFiles:\n- gem.png: square, transparent.",
            "--ref",
            reference.to_str().unwrap(),
        ],
    );
    assert!(ok, "{out}");
    assert!(
        out.contains("reference .daichi/art/icons/gem/reference/body.png"),
        "{out}"
    );
    assert!(out.contains("daichi art start icons/gem --wait"), "{out}");
    let (ok, out) = daichi(root, &["art", "use", "icons/gem", "--to", "assets/icons"]);
    assert!(!ok && out.contains("no images yet"), "{out}");

    // Codex "drew" it.
    let v1 = root.join(".daichi/art/icons/gem/results/v1");
    std::fs::create_dir_all(&v1).unwrap();
    std::fs::copy(&reference, v1.join("gem.png")).unwrap();
    let (ok, out) = daichi(root, &["art", "use", "icons/gem", "--to", "assets/icons"]);
    assert!(ok, "{out}");
    assert!(out.contains("→ assets/icons/gem.png"), "{out}");
    assert!(root.join("assets/icons/gem.png").is_file());
    let (ok, out) = daichi(root, &["art", "start", "icons/gem"]);
    assert!(!ok && out.contains("already drawn"), "{out}");
    let (ok, out) = daichi(root, &["art", "redraw", "icons/gem", "warmer rim light"]);
    assert!(ok && out.contains("now v2 (v1 kept)"), "{out}");
    assert!(v1.join("gem.png").is_file());

    // A rigged character an agent can start from.
    let (ok, out) = daichi(root, &["anim", "new", "heroine", "--name", "Heroine"]);
    assert!(ok && out.contains("daichi anim parts heroine"), "{out}");
    assert!(root.join(".daichi/characters/heroine/body.json").is_file());
}
