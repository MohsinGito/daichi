//! Puts what Daichi copies into games in the program, by its path in the repo: `kit/src/`,
//! `runtime/src/` and every folder of `engines/` without its demo and tests. A new file needs no
//! line here; after a new folder in `engines/`, touch this file (Cargo can't watch for one without
//! watching the demos too).

use std::fmt::Write as _;
use std::path::{Path, PathBuf};

/// In an engine's folder, but not for games: its demo, its tests, and what npm and tsc read.
const NOT_FOR_GAMES: [&str; 5] = [
    "demo",
    "test",
    "node_modules",
    "package.json",
    "tsconfig.json",
];

fn entries(dir: &Path) -> Vec<(PathBuf, String)> {
    let mut out: Vec<(PathBuf, String)> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| (e.path(), e.file_name().to_string_lossy().into_owned()))
        .filter(|(_, name)| !name.starts_with('.') && !name.ends_with(".test.ts"))
        .collect();
    out.sort();
    out
}

fn files(at: PathBuf, out: &mut Vec<PathBuf>) {
    if at.is_dir() {
        for (path, _) in entries(&at) {
            files(path, out);
        }
    } else {
        out.push(at);
    }
}

fn main() {
    let repo =
        PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("manifest dir")).join("../..");
    let mut roots = vec![repo.join("kit/src"), repo.join("runtime/src")];
    for (engine, _) in entries(&repo.join("engines")) {
        roots.extend(
            entries(&engine)
                .into_iter()
                .filter(|(_, name)| !NOT_FOR_GAMES.contains(&name.as_str()))
                .map(|(path, _)| path),
        );
    }
    println!("cargo:rerun-if-changed=build.rs");
    let mut sources = Vec::new();
    for root in roots {
        println!("cargo:rerun-if-changed={}", root.display());
        files(root, &mut sources);
    }
    let mut code = String::from("const SOURCES: &[(&str, &str)] = &[\n");
    for file in &sources {
        let path = file
            .strip_prefix(&repo)
            .expect("inside the repo")
            .to_string_lossy()
            .replace('\\', "/");
        let _ = writeln!(
            code,
            "    ({path:?}, include_str!({:?})),",
            file.display().to_string()
        );
    }
    code.push_str("];\n");
    let out = PathBuf::from(std::env::var("OUT_DIR").expect("out dir")).join("sources.rs");
    std::fs::write(out, code).expect("write sources.rs");
}
