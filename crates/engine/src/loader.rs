//! The content loader a game owns: the small part of Daichi's runtime that builds a game's own
//! content files (`<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`, `theme.json`), copied
//! into the game's source like Spine's runtime, and beside it the [`PARTS`] the game asked for
//! (its economy, its sound…). From then on it is the game's own code: nothing in it imports from
//! Daichi, and the game builds the same without `.daichi/`. `daichi content update` brings a newer
//! copy and never replaces a file the game changed unless asked to.
//!
//! It is made of the `loader/` in the engine's folder and what that uses of `runtime/src/`. An
//! engine whose `loader/` opens no content files (it has no `index.ts`) has only parts.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use daichi_project::sources::source;
use daichi_project::{EnginePack, Project, fsutil};
use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};

/// Where `daichi content add` puts the loader unless told otherwise, in the folder of the game's
/// page.
const DEFAULT_DIR: &str = "src/content-loader";
/// Written in the loader's folder: how Daichi finds it again (the game may move the folder) and
/// tells the files the game changed from the ones it didn't.
pub const MANIFEST: &str = "content-loader.json";

/// A part a game takes when it needs it, imported on its own (`content-loader/economy`): a file of
/// the engine's `loader/`, or a folder of `runtime/src/parts/` that is the same for every engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Part {
    pub id: &'static str,
    /// What it plays, as `daichi content add` lists it.
    pub what: &'static str,
}

pub const PARTS: &[Part] = &[
    Part {
        id: "characters",
        what: "rigged characters made in Daichi (<id>.rig.json)",
    },
    Part {
        id: "economy",
        what: "currencies, rewards, costs, unlocks and curves (economy/)",
    },
    Part {
        id: "catalog",
        what: "products, ads and offers (catalog/monetization.json)",
    },
    Part {
        id: "sound",
        what: "sound events and volume groups (audio/events.json, audio/buses.json)",
    },
    Part {
        id: "retention",
        what: "marks for steps and levels, and split tests (split-tests.json)",
    },
];

impl Part {
    /// Its file in the loader's folder.
    fn file(&self) -> String {
        format!("{}.ts", self.id)
    }

    /// The source it starts from, when the engine has it.
    fn entry(&self, engine: &EnginePack) -> Option<String> {
        [
            format!("loader/{}.ts", self.id),
            format!("{RUNTIME}parts/{}/index.ts", self.id),
        ]
        .into_iter()
        .find(|path| text_of(engine, path).is_some())
    }
}

/// The parts there are for an engine.
pub fn parts_for(engine: &EnginePack) -> impl Iterator<Item = &'static Part> + use<'_> {
    PARTS.iter().filter(move |p| p.entry(engine).is_some())
}

/// Where every engine's shared part of it is.
const RUNTIME: &str = "runtime/src/";
/// The engine's own part starts here.
const ENTRY: &str = "loader/index.ts";

/// A source file's text: one of the engine's folder (`loader/world.ts`), or of [`RUNTIME`].
fn text_of(engine: &EnginePack, path: &str) -> Option<Cow<'static, str>> {
    if path.starts_with(RUNTIME) {
        source(path).map(|(_, text)| Cow::Borrowed(text))
    } else {
        engine.file(path)
    }
}

/// Leads every copied file. The loader is type-checked where it is made; a game's own compiler
/// settings (and its engine version's types) don't apply to it, so its build can't fail on it.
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
    /// Files the loader no longer has that a file in `kept` still imports: they go once it doesn't.
    pub needed: Vec<String>,
}

fn fingerprint(text: &str) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in text.bytes() {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{h:016x}")
}

/// What a source file or a copied one imports: the text between the quotes.
static IMPORT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"((?:from|import)\s*\(?\s*")([^"]+)""#).expect("a valid regex"));

/// `path` without its last name, then along `to` (`../rig/pose`).
fn along(path: &str, to: &str) -> Option<String> {
    let mut at: Vec<&str> = path.split('/').collect();
    at.pop();
    for step in to.split('/') {
        match step {
            "." | "" => {}
            ".." => {
                at.pop()?;
            }
            name => at.push(name),
        }
    }
    Some(at.join("/"))
}

/// The source file an import names, from the file that has it. None for another package (the
/// engine itself).
fn resolve(engine: &EnginePack, from: &str, import: &str) -> Option<String> {
    let base = if import.starts_with('.') {
        along(from, import)?
    } else {
        format!("{RUNTIME}{}", import.strip_prefix("@daichi/runtime/")?)
    };
    [format!("{base}.ts"), format!("{base}/index.ts")]
        .into_iter()
        .find(|path| text_of(engine, path).is_some())
}

/// Where a source file goes in the loader's folder. What the game imports is at the top
/// (`index.ts`, `economy.ts`); the rest is in a folder named after the engine (`<id>/world.ts`) or keeps its
/// place in the runtime (`content/layout.ts`).
fn place(engine: &EnginePack, file: &str) -> String {
    if let Some(part) = PARTS
        .iter()
        .find(|p| p.entry(engine).as_deref() == Some(file))
    {
        return part.file();
    }
    match file.strip_prefix("loader/") {
        Some("index.ts") => "index.ts".to_owned(),
        Some(own) => format!("{}/{own}", engine.id),
        None => file.strip_prefix(RUNTIME).unwrap_or(file).to_owned(),
    }
}

/// The import of one file of the loader's folder in another: `../content/layout`.
fn relative(from: &str, to: &str) -> String {
    let from: Vec<&str> = from.split('/').collect();
    let to: Vec<&str> = to.trim_end_matches(".ts").split('/').collect();
    let shared = from.iter().zip(&to).take_while(|(a, b)| a == b).count();
    let up = "../".repeat(from.len() - 1 - shared);
    let up = if up.is_empty() { "./" } else { &up };
    format!("{up}{}", to[shared..].join("/"))
}

/// The loader's files for an engine, with `parts`: `(path in the loader's folder, text)`.
fn files(engine: &EnginePack, parts: &[&'static Part]) -> Result<Vec<(String, String)>> {
    let mut seen = BTreeSet::new();
    let mut stack: Vec<String> = parts.iter().filter_map(|p| p.entry(engine)).collect();
    if is_for(engine) {
        stack.push(ENTRY.to_owned());
    }
    let mut out = Vec::new();
    while let Some(file) = stack.pop() {
        if !seen.insert(file.clone()) {
            continue;
        }
        let text = text_of(engine, &file).ok_or_else(|| Error::NotFound(file.clone()))?;
        let name = place(engine, &file);
        let text = IMPORT.replace_all(&text, |found: &regex::Captures<'_>| {
            let Some(next) = resolve(engine, &file, &found[2]) else {
                return found[0].to_owned();
            };
            let import = relative(&name, &place(engine, &next));
            stack.push(next);
            format!("{}{import}\"", &found[1])
        });
        out.push((name.clone(), format!("{HEADER}{text}")));
    }
    out.sort();
    Ok(out)
}

/// The files among `had` that `kept` import, and what those import.
fn still_imported(dir: &Path, kept: &[String], had: &BTreeMap<String, String>) -> BTreeSet<String> {
    let mut found = BTreeSet::new();
    let mut stack = kept.to_vec();
    while let Some(file) = stack.pop() {
        let Ok(text) = std::fs::read_to_string(dir.join(&file)) else {
            continue;
        };
        for import in IMPORT.captures_iter(&text) {
            let Some(base) = along(&file, &import[2]).filter(|_| import[2].starts_with('.')) else {
                continue;
            };
            for name in [format!("{base}.ts"), format!("{base}/index.ts")] {
                if had.contains_key(&name) && found.insert(name.clone()) {
                    stack.push(name);
                }
            }
        }
    }
    found
}

/// Whether there is a content loader for an engine.
#[must_use]
pub fn is_for(engine: &EnginePack) -> bool {
    engine.file(ENTRY).is_some()
}

/// Whether an engine has a part of its own (a character player), so the shared ones go with it too.
#[must_use]
pub fn has_parts(engine: &EnginePack) -> bool {
    let own = |part: &Part| engine.file(&format!("loader/{}", part.file())).is_some();
    PARTS.iter().any(own)
}

/// The engine the game uses, when there is for it what `parts` ask: the content loader, or parts.
fn engine_of<'a>(project: &'a Project, parts: &[String]) -> Result<&'a EnginePack> {
    let engine = project.engine();
    if is_for(engine) || (has_parts(engine) && !parts.is_empty()) {
        return Ok(engine);
    }
    let known: Vec<_> = EnginePack::all()
        .iter()
        .filter(|pack| is_for(pack))
        .map(|pack| pack.label.as_str())
        .collect();
    let known = known.join(", ");
    Err(Error::Invalid(if engine.id.is_empty() {
        format!(
            "this game has no engine yet: install one, or write its id as \"engine\" in \
             .daichi/project.json (Daichi has a content loader for {known})"
        )
    } else if has_parts(engine) {
        let parts: Vec<_> = parts_for(engine).map(|p| p.id).collect();
        format!(
            "{} games have no content files, only parts: `daichi content add <part>` with {}",
            engine.label,
            parts.join(", ")
        )
    } else {
        format!(
            "Daichi has no content loader for {} games, only for {known}",
            engine.label
        )
    }))
}

/// The engine the game's loader was made for: the game's, unless that changed since.
fn engine_in<'a>(project: &'a Project, manifest: &Manifest) -> Result<&'a EnginePack> {
    let now: &EnginePack = project.engine();
    if now.id == manifest.engine {
        return Ok(now);
    }
    EnginePack::known(&manifest.engine).ok_or_else(|| {
        Error::Invalid(format!(
            "Daichi has no content loader for {} games",
            manifest.engine
        ))
    })
}

/// The loader's folder in the game, wherever the game keeps it.
#[must_use]
pub fn find(project: &Project) -> Option<PathBuf> {
    fn look(engine: &EnginePack, dir: &Path, depth: usize) -> Option<PathBuf> {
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
                        .is_some_and(|n| !n.starts_with('.') && n != "public" && !engine.skips(n))
            })
            .collect();
        folders.sort();
        folders.iter().find_map(|f| look(engine, f, depth - 1))
    }
    look(project.engine(), project.root(), 6)
}

/// The parts the game's loader has, by id.
#[must_use]
pub fn parts(project: &Project) -> Vec<&'static str> {
    let read = || {
        let manifest = fsutil::read_json(&find(project)?.join(MANIFEST)).ok()?;
        let engine = engine_in(project, &manifest).ok()?;
        Some(parts_in(engine, &manifest).iter().map(|p| p.id).collect())
    };
    read().unwrap_or_default()
}

fn parts_in(engine: &EnginePack, manifest: &Manifest) -> Vec<&'static Part> {
    parts_for(engine)
        .filter(|p| manifest.files.contains_key(&p.file()))
        .collect()
}

/// Copies the loader into the game with these parts (`dir` from the game's root, [`DEFAULT_DIR`]
/// when unset). A game that has the loader gets the parts it is missing, and what they share with
/// the loader comes up to this Daichi's.
pub fn add(project: &Project, ids: &[String], dir: Option<&str>) -> Result<Report> {
    let (at, manifest, engine) = match find(project) {
        Some(at) if ids.is_empty() => {
            return Err(Error::Invalid(format!(
                "the game already has the content loader at {} (`daichi content update` brings a newer copy)",
                project.relative(&at).unwrap_or_default()
            )));
        }
        Some(at) => {
            let manifest = fsutil::read_json(&at.join(MANIFEST))?;
            let engine = engine_in(project, &manifest)?;
            (at, manifest, engine)
        }
        None => {
            let at = match dir {
                Some(dir) => project.resolve(dir)?,
                None => project.page_dir().join(DEFAULT_DIR),
            };
            (at, Manifest::default(), engine_of(project, ids)?)
        }
    };
    let mut parts = parts_in(engine, &manifest);
    for id in ids {
        let part = parts_for(engine).find(|p| p.id == id).ok_or_else(|| {
            let known: Vec<_> = parts_for(engine).map(|p| p.id).collect();
            Error::Invalid(format!("no part {id:?} (there are: {})", known.join(", ")))
        })?;
        if !parts.contains(&part) {
            parts.push(part);
        }
    }
    write(project, engine, &at, &manifest, &parts, false)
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
    let engine = engine_in(project, &manifest)?;
    let parts = parts_in(engine, &manifest);
    write(project, engine, &dir, &manifest, &parts, force)
}

fn write(
    project: &Project,
    engine: &EnginePack,
    dir: &Path,
    before: &Manifest,
    parts: &[&'static Part],
    force: bool,
) -> Result<Report> {
    let io = |p: &Path, e| daichi_project::Error::io(p, e);
    let mut report = Report {
        dir: project.relative(dir).unwrap_or_default(),
        engine: engine.id.clone(),
        ..Report::default()
    };
    let mut after = Manifest {
        engine: engine.id.clone(),
        files: BTreeMap::new(),
    };
    let files = files(engine, parts)?;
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
    // A file the loader no longer has goes, unless the game changed it or still needs it.
    let gone: Vec<_> = before
        .files
        .iter()
        .filter(|(name, _)| !files.iter().any(|(n, _)| n == *name))
        .collect();
    for (name, written) in &gone {
        let text = std::fs::read_to_string(dir.join(name)).ok();
        if !force && text.is_some_and(|t| fingerprint(&t) != **written) {
            report.kept.push((*name).clone());
        }
    }
    let needed = still_imported(dir, &report.kept, &before.files);
    for (name, written) in gone {
        let path = dir.join(name);
        if report.kept.contains(name) || !path.is_file() {
            continue;
        }
        if needed.contains(name) {
            report.needed.push(name.clone());
            after.files.insert(name.clone(), written.clone());
            continue;
        }
        std::fs::remove_file(&path).map_err(|e| io(&path, e))?;
        report.removed.push(name.clone());
        // Its folder goes with its last file.
        for folder in path.ancestors().skip(1).take_while(|f| *f != dir) {
            if std::fs::remove_dir(folder).is_err() {
                break;
            }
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
            .insert("content/json.ts".into(), fingerprint("// older\n"));
        std::fs::write(moved.join("content/json.ts"), "// older\n").unwrap();
        std::fs::write(
            moved.join(MANIFEST),
            serde_json::to_string(&manifest).unwrap(),
        )
        .unwrap();

        let updated = update(&project, false).unwrap();
        assert_eq!(updated.dir, "src/game/content");
        assert_eq!(updated.written, ["content/json.ts"]);
        assert_eq!(updated.kept, ["index.ts"]);
        assert_eq!(
            std::fs::read_to_string(moved.join("index.ts")).unwrap(),
            "// the game's own\n"
        );

        let forced = update(&project, true).unwrap();
        assert_eq!(forced.written, ["index.ts"]);
    }

    #[test]
    fn goes_beside_the_code_of_the_games_page() {
        let (_dir, mut project) = game();
        let mut config = project.config.clone();
        let client = serde_json::json!({ "vite": "client" });
        config
            .run
            .insert("client".into(), serde_json::from_value(client).unwrap());
        project.save_config(config).unwrap();
        let added = add(&project, &[], None).unwrap();
        assert_eq!(added.dir, "client/src/content-loader");
        assert_eq!(
            add(&project, &["sound".into()], None).unwrap().dir,
            added.dir
        );
    }

    #[test]
    fn says_which_engines_it_is_for() {
        let (_dir, mut project) = game();
        let says = |project: &Project| add(project, &[], None).unwrap_err().to_string();
        let mut config = project.config.clone();
        config.engine = Some("anything".into());
        project.save_config(config.clone()).unwrap();
        assert!(says(&project).contains("no content loader for anything games"));
        config.engine = None;
        project.save_config(config).unwrap();
        assert!(says(&project).contains("no engine yet"));
    }

    #[test]
    fn an_engine_without_content_files_has_parts() {
        let (dir, mut project) = game();
        let own = dir.path().join(".daichi/engine");
        std::fs::create_dir_all(own.join("loader")).unwrap();
        std::fs::write(own.join("engine.json"), r#"{ "id": "mine" }"#).unwrap();
        std::fs::write(
            own.join("loader/characters.ts"),
            "import { RigFiles } from \"@daichi/runtime/rig/files\";\n",
        )
        .unwrap();
        project.reload().unwrap();
        let says = add(&project, &[], None).unwrap_err().to_string();
        assert!(says.contains("only parts") && says.contains("characters"));

        let added = add(&project, &["characters".into()], None).unwrap();
        assert!(added.written.contains(&"characters.ts".to_owned()));
        assert!(added.written.contains(&"rig/files.ts".to_owned()));
        assert!(!added.written.contains(&"index.ts".to_owned()));
        assert_eq!(parts(&project), ["characters"]);
        let same = update(&project, false).unwrap();
        assert!(same.written.is_empty() && same.kept.is_empty());
    }

    #[test]
    fn parts_come_when_asked_for_and_stay_current() {
        let (_dir, project) = game();
        add(&project, &[], None).unwrap();
        assert_eq!(parts(&project), [] as [&str; 0]);
        assert!(add(&project, &["shop".into()], None).is_err());

        let added = add(&project, &["economy".into()], None).unwrap();
        assert!(added.written.contains(&"economy.ts".to_owned()));
        assert!(
            added
                .written
                .contains(&"parts/economy/economy.ts".to_owned())
        );
        assert_eq!(parts(&project), ["economy"]);

        // Another one leaves the first, and an update brings both.
        let more = add(&project, &["characters".into()], None).unwrap();
        assert!(more.written.contains(&"phaser/rig.ts".to_owned()));
        assert_eq!(more.removed, [] as [String; 0]);
        assert_eq!(parts(&project), ["characters", "economy"]);
        let same = update(&project, false).unwrap();
        assert!(same.written.is_empty() && same.removed.is_empty());
    }

    #[test]
    fn a_file_the_games_own_change_needs_stays_until_it_doesnt() {
        let (dir, project) = game();
        add(&project, &[], None).unwrap();
        let loader = dir.path().join(DEFAULT_DIR);
        // As an older Daichi left it: two files this one no longer has, and the game's own change.
        let mut manifest: Manifest = fsutil::read_json(&loader.join(MANIFEST)).unwrap();
        std::fs::create_dir_all(loader.join("core")).unwrap();
        for (name, text) in [
            ("core/shake.ts", "import { ease } from \"./ease\";\n"),
            ("core/ease.ts", "export const ease = 1;\n"),
            ("core/unused.ts", "export {};\n"),
        ] {
            std::fs::write(loader.join(name), text).unwrap();
            manifest.files.insert(name.into(), fingerprint(text));
        }
        fsutil::write_json(&loader.join(MANIFEST), &manifest).unwrap();
        let feel = loader.join("phaser/feel.ts");
        std::fs::write(&feel, "import { shake } from \"../core/shake\";\n").unwrap();

        let first = update(&project, false).unwrap();
        assert_eq!(first.kept, ["phaser/feel.ts"]);
        assert_eq!(first.needed, ["core/ease.ts", "core/shake.ts"]);
        assert_eq!(first.removed, ["core/unused.ts"]);
        assert!(loader.join("core/ease.ts").is_file());

        std::fs::write(&feel, "// the game's own\n").unwrap();
        let then = update(&project, false).unwrap();
        assert_eq!(then.removed, ["core/ease.ts", "core/shake.ts"]);
        assert_eq!(then.needed, [] as [String; 0]);
        assert!(!loader.join("core").exists());
    }

    #[test]
    fn comes_from_the_games_own_pack_when_it_has_one() {
        let (dir, project) = game();
        let own = dir.path().join(".daichi/engine");
        std::fs::create_dir_all(own.join("loader")).unwrap();
        std::fs::write(own.join("engine.json"), r#"{ "id": "mine" }"#).unwrap();
        let mut project = project;
        project.reload().unwrap();
        assert!(add(&project, &[], None).is_err(), "it has no loader");
        for (file, text) in [
            ("index.ts", "import { draw } from \"./draw\";\n"),
            (
                "draw.ts",
                "import { json } from \"@daichi/runtime/content/json\";\n",
            ),
        ] {
            std::fs::write(own.join("loader").join(file), text).unwrap();
        }
        let added = add(&project, &["sound".into()], None).unwrap();
        for file in ["index.ts", "mine/draw.ts", "content/json.ts", "sound.ts"] {
            assert!(added.written.contains(&file.to_owned()), "{file}");
        }
        assert_eq!(parts(&project), ["sound"]);
    }

    /// The loader and its parts are the game's own: every import is in the folder, or a package.
    #[test]
    fn the_copied_files_need_nothing_of_daichi() {
        let with_loader = |p: &&EnginePack| p.file("loader/index.ts").is_some();
        for pack in EnginePack::all().iter().filter(with_loader) {
            let all: Vec<_> = parts_for(pack).collect();
            let copied = files(pack, &all).unwrap();
            for (name, text) in &copied {
                for import in IMPORT.captures_iter(text) {
                    let to = &import[2];
                    if to.starts_with("./content-loader") {
                        continue; // the example in a file's comment
                    }
                    let found = if to.starts_with('.') {
                        let file = along(name, to).map(|base| format!("{base}.ts"));
                        copied.iter().any(|(n, _)| Some(n) == file.as_ref())
                    } else {
                        !to.starts_with("@daichi/")
                    };
                    assert!(found, "{} {name} imports {to}", pack.id);
                }
            }
        }
    }
}
