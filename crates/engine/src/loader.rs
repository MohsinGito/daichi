//! The content loader a game owns: the small part of Daichi's runtime that builds a game's own
//! content files (`<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`, `theme.json`), copied
//! into the game's source like Spine's runtime, and beside it the [`PARTS`] the game asked for
//! (its economy, its sound…). From then on it is the game's own code: nothing in it imports from
//! Daichi, and the game builds the same without `.daichi/`. `daichi content update` brings a newer
//! copy and never replaces a file the game changed unless asked to.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::error::{Error, Result};
use crate::kit_copy;

/// Where `daichi content add` puts the loader unless told otherwise.
pub const DEFAULT_DIR: &str = "src/content-loader";
/// Written in the loader's folder: how Daichi finds it again (the game may move the folder) and
/// tells the files the game changed from the ones it didn't.
pub const MANIFEST: &str = "content-loader.json";

/// What the loader is built from: the entry in Daichi's player per engine. Every file it
/// imports comes with it.
const ENTRIES: &[(&str, &str)] = &[
    ("phaser", "src/loader.phaser.ts"),
    ("three", "src/loader.three.ts"),
];

/// A part a game takes when it needs it, imported on its own (`content-loader/economy`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Part {
    pub id: &'static str,
    /// The engine it draws with, or `None` when it's the same for every engine.
    engine: Option<&'static str>,
    entry: &'static str,
    /// What it plays, as `daichi content add` lists it.
    pub what: &'static str,
}

pub const PARTS: &[Part] = &[
    Part {
        id: "characters",
        engine: Some("phaser"),
        entry: "src/characters.phaser.ts",
        what: "rigged characters made in Daichi (<id>.rig.json)",
    },
    Part {
        id: "characters",
        engine: Some("three"),
        entry: "src/characters.three.ts",
        what: "rigged characters made in Daichi (<id>.rig.json)",
    },
    Part {
        id: "economy",
        engine: None,
        entry: "src/economy.ts",
        what: "currencies, rewards, costs, unlocks and curves (economy/)",
    },
    Part {
        id: "catalog",
        engine: None,
        entry: "src/catalog.ts",
        what: "products, ads and offers (catalog/monetization.json)",
    },
    Part {
        id: "sound",
        engine: None,
        entry: "src/sound.ts",
        what: "sound events and volume groups (audio/events.json, audio/buses.json)",
    },
    Part {
        id: "retention",
        engine: None,
        entry: "src/retention.ts",
        what: "marks for steps and levels, and split tests (split-tests.json)",
    },
];

impl Part {
    /// Its file in the loader's folder.
    fn file(&self) -> String {
        format!("{}.ts", self.id)
    }
}

/// The parts there are for an engine.
pub fn parts_for(engine: &str) -> impl Iterator<Item = &'static Part> + use<'_> {
    PARTS
        .iter()
        .filter(move |p| p.engine.is_none_or(|e| e == engine))
}

/// Leads every copied file. The loader is type-checked where it is made; a game's own compiler
/// settings (and its Phaser version's types) don't apply to it, so its build can't fail on it.
const HEADER: &str = "// @ts-nocheck\n// Part of this game's content loader (`daichi content update` brings a newer copy).\n";

#[derive(Debug, Default, Serialize, Deserialize)]
struct Manifest {
    engine: String,
    /// Each file as Daichi wrote it: path in the folder → fingerprint of its text.
    files: BTreeMap<String, String>,
}

/// What `add` or `update` did.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Report {
    /// The loader's folder, from the game's root.
    pub dir: String,
    pub engine: String,
    /// Files written (new, or a newer copy of one the game hadn't changed).
    pub written: Vec<String>,
    /// Files the game changed, with a newer copy available: left as they are.
    pub kept: Vec<String>,
    /// Files the loader no longer has, removed.
    pub removed: Vec<String>,
}

fn fingerprint(text: &str) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in text.bytes() {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{h:016x}")
}

/// The file a relative import names, from the file that imports it.
fn resolve(from: &str, import: &str) -> Option<&'static str> {
    let mut parts: Vec<&str> = from.split('/').collect();
    parts.pop();
    for seg in import.split('/') {
        match seg {
            "." | "" => {}
            ".." => {
                parts.pop()?;
            }
            s => parts.push(s),
        }
    }
    let base = parts.join("/");
    [format!("{base}.ts"), format!("{base}/index.ts")]
        .iter()
        .find_map(|p| kit_copy::source(p))
        .map(|(path, _)| path)
}

/// The loader's files for an engine, with `parts`: `(path in the loader's folder, text)`. The entry
/// becomes `index.ts` and a part `<id>.ts`; what they import keeps its place beside them
/// (`core/…`, `phaser/…`).
fn files(engine: &str, parts: &[&'static Part]) -> Result<Vec<(String, String)>> {
    let entry = ENTRIES
        .iter()
        .find(|(e, _)| *e == engine)
        .map(|(_, f)| *f)
        .ok_or_else(|| {
            Error::Invalid(format!(
                "there is no content loader for {engine} yet (it exists for: {})",
                ENTRIES
                    .iter()
                    .map(|(e, _)| *e)
                    .collect::<Vec<_>>()
                    .join(", ")
            ))
        })?;
    let import =
        regex::Regex::new(r#"(?:from|import)\s*\(?\s*"(\.[^"]+)""#).expect("a valid regex");
    let mut seen = BTreeSet::new();
    let mut stack = vec![entry];
    stack.extend(parts.iter().map(|p| p.entry));
    let mut out = Vec::new();
    while let Some(file) = stack.pop() {
        if !seen.insert(file) {
            continue;
        }
        let (_, text) = kit_copy::source(file)
            .ok_or_else(|| Error::NotFound(format!("the runtime's {file}")))?;
        for found in import.captures_iter(text) {
            if let Some(next) = resolve(file, &found[1]) {
                stack.push(next);
            }
        }
        let inside = file.strip_prefix("src/").unwrap_or(file);
        let name = if file == entry {
            "index.ts".to_owned()
        } else {
            parts
                .iter()
                .find(|p| p.entry == file)
                .map_or_else(|| inside.to_owned(), |p| p.file())
        };
        out.push((name, format!("{HEADER}{text}")));
    }
    out.sort();
    Ok(out)
}

/// The engine the game uses, from its `package.json`.
pub fn engine_of(project: &Project) -> Result<String> {
    let pkg: Value = fsutil::read_json(&project.root().join("package.json"))?;
    let uses = |name: &str| {
        ["dependencies", "devDependencies"]
            .iter()
            .any(|group| pkg.get(group).and_then(|g| g.get(name)).is_some())
    };
    ENTRIES
        .iter()
        .map(|(engine, _)| *engine)
        .find(|engine| uses(engine))
        .map(str::to_owned)
        .ok_or_else(|| {
            Error::Invalid(format!(
                "package.json lists none of the engines the content loader exists for ({})",
                ENTRIES
                    .iter()
                    .map(|(e, _)| *e)
                    .collect::<Vec<_>>()
                    .join(", ")
            ))
        })
}

const SKIP: [&str; 6] = ["node_modules", ".daichi", ".git", "dist", "build", "public"];

/// The loader's folder in the game, wherever the game keeps it.
#[must_use]
pub fn find(project: &Project) -> Option<PathBuf> {
    fn look(dir: &Path, depth: usize) -> Option<PathBuf> {
        if dir.join(MANIFEST).is_file() {
            return Some(dir.to_owned());
        }
        if depth == 0 {
            return None;
        }
        let mut folders: Vec<PathBuf> = std::fs::read_dir(dir)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.is_dir()
                    && p.file_name()
                        .and_then(|n| n.to_str())
                        .is_some_and(|n| !SKIP.contains(&n))
            })
            .collect();
        folders.sort();
        folders.iter().find_map(|f| look(f, depth - 1))
    }
    look(project.root(), 6)
}

/// The parts the game's loader has, by id.
#[must_use]
pub fn parts(project: &Project) -> Vec<&'static str> {
    find(project)
        .and_then(|dir| fsutil::read_json::<Manifest>(&dir.join(MANIFEST)).ok())
        .map(|m| parts_in(&m).iter().map(|p| p.id).collect())
        .unwrap_or_default()
}

fn parts_in(manifest: &Manifest) -> Vec<&'static Part> {
    parts_for(&manifest.engine)
        .filter(|p| manifest.files.contains_key(&p.file()))
        .collect()
}

/// Copies the loader into the game with these parts (`dir` from the game's root, [`DEFAULT_DIR`]
/// when unset). A game that has the loader gets the parts it is missing, and what they share with
/// the loader comes up to this Daichi's.
pub fn add(project: &Project, ids: &[String], dir: Option<&str>) -> Result<Report> {
    let (at, manifest) = match find(project) {
        Some(at) if ids.is_empty() => {
            return Err(Error::Invalid(format!(
                "the game already has the content loader at {} (`daichi content update` brings a newer copy)",
                project.relative(&at).unwrap_or_default()
            )));
        }
        Some(at) => {
            let manifest = fsutil::read_json(&at.join(MANIFEST))?;
            (at, manifest)
        }
        None => (
            project.resolve(dir.unwrap_or(DEFAULT_DIR))?,
            Manifest {
                engine: engine_of(project)?,
                ..Manifest::default()
            },
        ),
    };
    let mut parts = parts_in(&manifest);
    for id in ids {
        let part = parts_for(&manifest.engine)
            .find(|p| p.id == id)
            .ok_or_else(|| {
                let known: Vec<_> = parts_for(&manifest.engine).map(|p| p.id).collect();
                Error::Invalid(format!("no part {id:?} (there are: {})", known.join(", ")))
            })?;
        if !parts.contains(&part) {
            parts.push(part);
        }
    }
    write(project, &at, &manifest, &parts, false)
}

/// Brings the game's loader up to this Daichi's. A file the game changed is left alone (and
/// listed) unless `force`.
pub fn update(project: &Project, force: bool) -> Result<Report> {
    let dir = find(project).ok_or_else(|| {
        Error::Invalid(
            "the game has no content loader yet (`daichi content add` copies it in)".into(),
        )
    })?;
    let manifest: Manifest = fsutil::read_json(&dir.join(MANIFEST))?;
    write(project, &dir, &manifest, &parts_in(&manifest), force)
}

fn write(
    project: &Project,
    dir: &Path,
    before: &Manifest,
    parts: &[&'static Part],
    force: bool,
) -> Result<Report> {
    let io = |p: &Path, e| daichi_project::Error::io(p, e);
    let mut report = Report {
        dir: project.relative(dir).unwrap_or_default(),
        engine: before.engine.clone(),
        ..Report::default()
    };
    let mut after = Manifest {
        engine: before.engine.clone(),
        files: BTreeMap::new(),
    };
    let files = files(&before.engine, parts)?;
    for (name, text) in &files {
        let path = dir.join(name);
        let on_disk = std::fs::read_to_string(&path).ok();
        let as_written = before.files.get(name);
        // The game's own change: what's there is neither what Daichi wrote nor the new copy.
        let changed = on_disk
            .as_deref()
            .is_some_and(|t| t != text && as_written.is_none_or(|w| *w != fingerprint(t)));
        if changed && !force {
            report.kept.push(name.clone());
            if let Some(w) = as_written {
                after.files.insert(name.clone(), w.clone());
            }
            continue;
        }
        if on_disk.as_deref() != Some(text.as_str()) {
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| io(parent, e))?;
            }
            fsutil::write_atomic(&path, text.as_bytes())?;
            report.written.push(name.clone());
        }
        after.files.insert(name.clone(), fingerprint(text));
    }
    // A file the loader no longer has goes, unless the game changed it.
    for (name, written) in &before.files {
        if files.iter().any(|(n, _)| n == name) {
            continue;
        }
        let path = dir.join(name);
        match std::fs::read_to_string(&path) {
            Ok(text) if fingerprint(&text) == *written || force => {
                std::fs::remove_file(&path).map_err(|e| io(&path, e))?;
                report.removed.push(name.clone());
            }
            Ok(_) => report.kept.push(name.clone()),
            Err(_) => {}
        }
    }
    fsutil::write_atomic(
        &dir.join(MANIFEST),
        fsutil::format_json(&serde_json::to_value(&after).unwrap_or_default()).as_bytes(),
    )?;
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("package.json"),
            r#"{ "dependencies": { "phaser": "^4.0.0" } }"#,
        )
        .unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        (dir, project)
    }

    #[test]
    fn adds_then_updates_without_replacing_the_games_changes() {
        let (dir, project) = game();
        let added = add(&project, &[], None).unwrap();
        assert_eq!(added.dir, DEFAULT_DIR);
        assert!(added.written.contains(&"index.ts".to_owned()));
        assert!(add(&project, &[], None).is_err());

        // Nothing to do when it is current.
        let same = update(&project, false).unwrap();
        assert!(same.written.is_empty() && same.kept.is_empty());

        // The game moves the folder and changes a file; an older copy of another file is there.
        let moved = dir.path().join("src/game/content");
        std::fs::create_dir_all(moved.parent().unwrap()).unwrap();
        std::fs::rename(dir.path().join(DEFAULT_DIR), &moved).unwrap();
        std::fs::write(moved.join("index.ts"), "// the game's own\n").unwrap();
        let mut manifest: Manifest = fsutil::read_json(&moved.join(MANIFEST)).unwrap();
        manifest
            .files
            .insert("core/json.ts".into(), fingerprint("// older\n"));
        std::fs::write(moved.join("core/json.ts"), "// older\n").unwrap();
        std::fs::write(
            moved.join(MANIFEST),
            serde_json::to_string(&manifest).unwrap(),
        )
        .unwrap();

        let updated = update(&project, false).unwrap();
        assert_eq!(updated.dir, "src/game/content");
        assert_eq!(updated.written, ["core/json.ts"]);
        assert_eq!(updated.kept, ["index.ts"]);
        assert_eq!(
            std::fs::read_to_string(moved.join("index.ts")).unwrap(),
            "// the game's own\n"
        );

        let forced = update(&project, true).unwrap();
        assert_eq!(forced.written, ["index.ts"]);
    }

    #[test]
    fn parts_come_when_asked_for_and_stay_current() {
        let (_dir, project) = game();
        add(&project, &[], None).unwrap();
        assert_eq!(parts(&project), [] as [&str; 0]);
        assert!(add(&project, &["shop".into()], None).is_err());

        let added = add(&project, &["economy".into()], None).unwrap();
        assert!(added.written.contains(&"economy.ts".to_owned()));
        assert!(added.written.contains(&"core/economy.ts".to_owned()));
        assert_eq!(parts(&project), ["economy"]);

        // Another one leaves the first, and an update brings both.
        let more = add(&project, &["characters".into()], None).unwrap();
        assert!(more.written.contains(&"phaser/rig.ts".to_owned()));
        assert_eq!(more.removed, [] as [String; 0]);
        assert_eq!(parts(&project), ["characters", "economy"]);
        let same = update(&project, false).unwrap();
        assert!(same.written.is_empty() && same.removed.is_empty());
    }

    /// The loader and its parts are the game's own: they import nothing of Daichi's.
    #[test]
    fn the_copied_files_need_nothing_of_daichi() {
        for (engine, _) in ENTRIES {
            let all: Vec<_> = parts_for(engine).collect();
            for (name, text) in files(engine, &all).unwrap() {
                assert!(!text.contains("from \"@daichi/"), "{engine} {name}");
            }
        }
    }
}
