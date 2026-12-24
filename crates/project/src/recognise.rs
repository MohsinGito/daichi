//! Which engine a game's folder is, and how its page starts. Looked at while `project.json` doesn't
//! say one of them: when a project is made or opened, and when a package or an engine's file comes
//! in it, or a pack of its own. The answer is written in `project.json`, and from then on only that
//! counts.

use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::config::{RunCommand, Start};
use crate::engine::EnginePack;
use crate::error::Result;
use crate::fsutil;
use crate::project::Project;

/// How deep the folder with the engine may be (`client/`, `packages/game/`).
const DEPTH: usize = 2;

/// What a game's folder shows.
#[derive(Debug, Default)]
pub struct Found {
    pub engine: Option<EnginePack>,
    /// The folder the engine is in, from the root with a trailing `/`.
    pub folder: String,
    /// How the game's page starts.
    pub client: Option<RunCommand>,
}

/// Looks for an engine in `root` and the folders in it, the nearest first. The pack a game has
/// itself says which one it is, whatever else is there.
#[must_use]
pub fn look(root: &Path) -> Found {
    let folders = folders(root);
    let own = EnginePack::own(root).and_then(Result::ok);
    let packs = own.as_ref().map_or(EnginePack::all(), std::slice::from_ref);
    let engine = folders
        .iter()
        .find_map(|dir| packs.iter().find(|pack| uses(dir, pack)))
        .or(own.as_ref());
    let (folder, client) = start(root, &folders, engine);
    Found {
        engine: engine.cloned(),
        folder,
        client,
    }
}

/// How the page of the game in `root` starts, made with this engine.
#[must_use]
pub fn client(root: &Path, engine: &EnginePack) -> Option<RunCommand> {
    start(root, &folders(root), Some(engine)).1
}

/// The folder the engine is in, from the root with a trailing `/`; empty for the root.
#[must_use]
pub fn folder(root: &Path, engine: &EnginePack) -> String {
    start(root, &folders(root), Some(engine)).0
}

/// Which version of its engine the game in `root` is made with, as the engine's own file there says
/// (`version` in `engine.json`). None when it says something else than a number.
#[must_use]
pub fn version(root: &Path, engine: &EnginePack) -> Option<String> {
    let said = engine.version.as_ref()?;
    let file = files_like(&root.join(folder(root, engine)), &said.file).next()?;
    let text = std::fs::read_to_string(file).ok()?;
    let (_, rest) = text.split_once(&said.after)?;
    let version = rest
        .trim_start_matches([' ', '"'])
        .split(|c: char| c.is_whitespace() || "\",)".contains(c))
        .next()?;
    version
        .starts_with(|c: char| c.is_ascii_digit())
        .then(|| version.to_owned())
}

/// The folder the engine is in, else the first one with a page, else the root; and how the page
/// there starts, unless the engine says that itself.
fn start(
    root: &Path,
    folders: &[PathBuf],
    engine: Option<&EnginePack>,
) -> (String, Option<RunCommand>) {
    let dir = engine
        .and_then(|engine| folders.iter().find(|dir| uses(dir, engine)))
        .or_else(|| folders.iter().find(|dir| page(dir, "").is_some()))
        .unwrap_or(&folders[0]);
    let folder = fsutil::relative_slash(root, dir)
        .filter(|rel| !rel.is_empty())
        .map_or_else(String::new, |rel| format!("{rel}/"));
    let client = engine
        .and_then(|e| e.run.clone())
        .or_else(|| page(dir, &folder))
        .or_else(|| finished_page(root));
    (folder, client)
}

/// Writes in `project.json` what it doesn't say yet, the engine or how the page starts, when the
/// folder shows it; whether it did. An engine that is written there stays, unless the game now has a
/// pack of its own.
pub fn recognise(project: &mut Project) -> Result<bool> {
    let own = EnginePack::own(project.root()).is_some();
    let says = &project.config;
    if says.engine.is_some() && !own && says.run.contains_key("client") {
        return Ok(false);
    }
    let found = look(project.root());
    // As it is on disk now: an agent may be writing in it too.
    project.reload()?;
    let mut config = project.config.clone();
    if own || config.engine.is_none() {
        config.engine = found.engine.map(|engine| engine.id).or(config.engine);
    }
    if !config.run.contains_key("client") {
        let engine = EnginePack::load(project.root(), config.engine.as_deref());
        let client = client(project.root(), &engine);
        config
            .run
            .extend(client.map(|run| ("client".to_owned(), run)));
    }
    if config == project.config {
        return Ok(false);
    }
    project.save_config(config)?;
    Ok(true)
}

/// Whether a change to this file can say which engine a game uses.
#[must_use]
pub fn tells_the_engine(rel: &str) -> bool {
    matches("package.json", rel)
        // The folder alone: it came or went as a whole.
        || [".daichi/engine/engine.json", ".daichi/engine"].contains(&rel)
        || EnginePack::all()
            .iter()
            .flat_map(|pack| &pack.files)
            .any(|pattern| matches(pattern, rel))
}

/// `root` and the folders in it, the nearest first.
fn folders(root: &Path) -> Vec<PathBuf> {
    let common = EnginePack::default();
    let mut out = vec![root.to_owned()];
    let mut level = out.clone();
    for _ in 0..DEPTH {
        let mut next: Vec<PathBuf> = level
            .iter()
            .flat_map(|dir| std::fs::read_dir(dir).into_iter().flatten().flatten())
            .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
            .filter(|e| {
                let name = e.file_name();
                let name = name.to_string_lossy();
                !name.starts_with('.') && !common.skips(&name)
            })
            .map(|e| e.path())
            .collect();
        next.sort();
        out.extend(next.iter().cloned());
        level = next;
    }
    out
}

/// Whether a folder has a package or a file only games of this engine have.
fn uses(dir: &Path, pack: &EnginePack) -> bool {
    let package = package(dir);
    pack.packages.iter().any(|name| lists(&package, name))
        || pack
            .files
            .iter()
            .any(|pattern| files_like(dir, pattern).next().is_some())
}

/// The files in `dir` that `pattern` means: a path from it, `*` in the name standing for anything.
fn files_like(dir: &Path, pattern: &str) -> impl Iterator<Item = PathBuf> {
    let (above, name) = pattern.rsplit_once('/').unwrap_or(("", pattern));
    std::fs::read_dir(dir.join(above))
        .into_iter()
        .flatten()
        .flatten()
        .filter(move |e| matches(name, &e.file_name().to_string_lossy()))
        .map(|e| e.path())
}

/// Whether the last names of `path` are `pattern`; `*` in a name stands for anything.
fn matches(pattern: &str, path: &str) -> bool {
    let mut path = path.rsplit('/');
    pattern.rsplit('/').all(|wanted| {
        path.next()
            .is_some_and(|name| fsutil::is_like(name, wanted))
    })
}

fn package(dir: &Path) -> Value {
    fsutil::read_json(&dir.join("package.json")).unwrap_or_default()
}

fn lists(package: &Value, name: &str) -> bool {
    ["dependencies", "devDependencies"]
        .iter()
        .any(|group| package[group].get(name).is_some())
}

/// How the page made in `dir` starts: on Vite, else with its `dev` script.
fn page(dir: &Path, folder: &str) -> Option<RunCommand> {
    let package = package(dir);
    let dev = package["scripts"]["dev"].as_str();
    let config = ["ts", "mts", "js", "mjs"]
        .iter()
        .find_map(|end| std::fs::read_to_string(dir.join(format!("vite.config.{end}"))).ok());
    let mut run = if config.is_some() || lists(&package, "vite") {
        RunCommand {
            start: Start::Vite {
                vite: match folder.trim_end_matches('/') {
                    "" => ".".to_owned(),
                    folder => folder.to_owned(),
                },
            },
            port: None,
            url: None,
        }
    } else {
        dev?;
        RunCommand {
            start: Start::Cmd {
                cmd: format!("{} dev", runner(dir)),
                cwd: (!folder.is_empty()).then(|| folder.trim_end_matches('/').to_owned()),
            },
            port: None,
            url: None,
        }
    };
    run.port = dev
        .and_then(script_port)
        .or_else(|| config_port(&config?))
        .or_else(|| run.port());
    Some(run)
}

/// A folder that is a page as it is, such as an engine's finished web build: Daichi serves it.
fn finished_page(root: &Path) -> Option<RunCommand> {
    let is_one = root.join("index.html").is_file() && !root.join("package.json").exists();
    is_one.then(|| RunCommand {
        start: Start::Cmd {
            cmd: "node .daichi/local/kit/serve-folder.js . $PORT".to_owned(),
            cwd: None,
        },
        port: Some(5190),
        url: None,
    })
}

/// How the package manager of a folder runs a script, by its lock file there or above.
pub(crate) fn runner(dir: &Path) -> &'static str {
    const LOCKS: [(&str, &str); 5] = [
        ("bun.lock", "bun run"),
        ("bun.lockb", "bun run"),
        ("pnpm-lock.yaml", "pnpm run"),
        ("yarn.lock", "yarn"),
        ("package-lock.json", "npm run"),
    ];
    dir.ancestors()
        .take(DEPTH + 1)
        .find_map(|dir| LOCKS.iter().find(|(lock, _)| dir.join(lock).exists()))
        .map_or("npm run", |(_, runs)| runs)
}

/// `--port N` or `-p N` in a script.
fn script_port(script: &str) -> Option<u16> {
    let mut words = script.split_whitespace();
    while let Some(word) = words.next() {
        let value = match word.split_once('=') {
            Some(("--port", value)) => Some(value),
            _ if word == "--port" || word == "-p" => words.next(),
            _ => None,
        };
        if let Some(port) = value.and_then(|v| v.parse().ok()) {
            return Some(port);
        }
    }
    None
}

/// The first `port: N` in a config file's text.
fn config_port(text: &str) -> Option<u16> {
    text.match_indices("port").find_map(|(i, _)| {
        let rest = text[i + 4..].trim_start().strip_prefix(':')?.trim_start();
        let digits: String = rest.chars().take_while(char::is_ascii_digit).collect();
        digits.parse().ok()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::init::{InitOptions, init};

    fn write(root: &Path, file: &str, text: &str) {
        let path = root.join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    fn vite(folder: &str, port: u16) -> RunCommand {
        RunCommand {
            start: Start::Vite {
                vite: folder.into(),
            },
            port: Some(port),
            url: None,
        }
    }

    #[test]
    fn finds_the_engine_and_its_page_where_they_are() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        assert!(look(root).engine.is_none() && look(root).client.is_none());

        // A monorepo: Vite is installed at the top, and the game is one of its packages.
        write(
            root,
            "package.json",
            r#"{ "devDependencies": { "turbo": "2" } }"#,
        );
        write(
            root,
            "node_modules/three/package.json",
            r#"{ "dependencies": { "phaser": "1" } }"#,
        );
        write(
            root,
            "packages/game/package.json",
            r#"{ "dependencies": { "three": "1" } }"#,
        );
        write(
            root,
            "packages/game/vite.config.ts",
            "export default { server: { port: 4100 } }",
        );
        let found = look(root);
        assert_eq!(found.engine.unwrap().id, "three");
        assert_eq!(found.folder, "packages/game/");
        assert_eq!(found.client, Some(vite("packages/game", 4100)));

        // The nearest one is the game; a port in its script counts first.
        write(
            root,
            "client/package.json",
            r#"{ "scripts": { "dev": "vite --port 4000" }, "dependencies": { "phaser": "4" }, "devDependencies": { "vite": "8" } }"#,
        );
        let found = look(root);
        assert_eq!(found.engine.unwrap().id, "phaser");
        assert_eq!(found.client, Some(vite("client", 4000)));
    }

    #[test]
    fn a_page_that_is_not_on_vite_starts_with_its_script() {
        let dir = tempfile::tempdir().unwrap();
        write(
            dir.path(),
            "web/package.json",
            r#"{ "scripts": { "dev": "webpack serve" }, "dependencies": { "three": "1" } }"#,
        );
        write(dir.path(), "pnpm-lock.yaml", "");
        let client = look(dir.path()).client.unwrap();
        assert_eq!(client.to_string(), "pnpm run dev");
        assert_eq!((client.folder().as_str(), client.port()), ("web/", None));
    }

    #[test]
    fn a_folder_that_is_a_page_already_is_served() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "index.html", "");
        write(dir.path(), "Build/game.wasm", "");
        let client = look(dir.path()).client.unwrap();
        let served = "node .daichi/local/kit/serve-folder.js . $PORT";
        assert_eq!(client.to_string(), served);
        // One with a package is made with something: how it starts is for the game to say.
        write(dir.path(), "package.json", "{}");
        assert_eq!(look(dir.path()).client, None);
    }

    #[test]
    fn an_engine_that_makes_no_page_is_known_by_its_files() {
        // Made up: as much of each project as Daichi reads.
        let unity =
            "m_EditorVersion: 6000.3.31f1\nm_EditorVersionWithRevision: 6000.3.31f1 (0123)\n";
        let unreal = |version: &str| {
            format!("{{\n\t\"FileVersion\": 3,\n\t\"EngineAssociation\": \"{version}\",\n}}")
        };
        let built_from_source = unreal("{5C3D2A1B-0000-4000-8000-0123456789AB}");
        for (file, text, id, version) in [
            (
                "ProjectSettings/ProjectVersion.txt",
                unity,
                "unity",
                Some("6000.3.31f1"),
            ),
            ("RookRun.uproject", &unreal("5.6"), "unreal", Some("5.6")),
            ("RookRun.uproject", &built_from_source, "unreal", None),
            ("RookRun.uproject", &unreal(""), "unreal", None),
        ] {
            for folder in ["", "client/"] {
                let dir = tempfile::tempdir().unwrap();
                write(dir.path(), &format!("{folder}{file}"), text);
                let found = look(dir.path());
                let engine = found.engine.unwrap();
                assert_eq!((engine.id.as_str(), found.folder.as_str()), (id, folder));
                assert_eq!(super::version(dir.path(), &engine).as_deref(), version);
                // Daichi can't run it: nothing to start, nothing to press.
                assert_eq!((found.client, engine.can.len()), (None, 0));
                assert!(tells_the_engine(&format!("{folder}{file}")));
            }
        }
    }

    #[test]
    fn writes_an_engine_installed_later_once() {
        let dir = tempfile::tempdir().unwrap();
        let mut project = init(dir.path(), InitOptions::default()).unwrap();
        assert_eq!(project.config.engine, None);
        assert!(!recognise(&mut project).unwrap());

        write(
            dir.path(),
            "package.json",
            r#"{ "dependencies": { "three": "1" }, "devDependencies": { "vite": "8" } }"#,
        );
        assert!(recognise(&mut project).unwrap());
        assert_eq!(project.engine().id, "three");
        let saved = Project::open(dir.path()).unwrap();
        assert_eq!(saved.config.engine.as_deref(), Some("three"));
        assert_eq!(saved.config.client(), Some(&vite(".", 5173)));

        // Written is written: another package changes nothing.
        write(
            dir.path(),
            "package.json",
            r#"{ "dependencies": { "phaser": "4" } }"#,
        );
        assert!(!recognise(&mut project).unwrap());
        assert_eq!(project.engine().id, "three");
    }

    #[test]
    fn a_game_that_starts_empty_gets_its_page_when_it_is_there() {
        // Whichever engine it was given: one of Daichi's, one it doesn't know, none yet.
        for engine in [Some("three"), Some("Godot"), None] {
            let dir = tempfile::tempdir().unwrap();
            let mut project = init(dir.path(), InitOptions::default()).unwrap();
            project.config.engine = engine.map(str::to_owned);
            project.save_config(project.config.clone()).unwrap();
            write(
                dir.path(),
                "package.json",
                r#"{ "scripts": { "dev": "vite --port 4000" }, "devDependencies": { "vite": "8" } }"#,
            );
            assert!(recognise(&mut project).unwrap());
            assert_eq!(project.config.engine.as_deref(), engine);
            assert_eq!(project.config.client(), Some(&vite(".", 4000)));
        }
    }

    #[test]
    fn a_pack_in_the_game_says_which_engine_it_is() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        write(
            root,
            "client/package.json",
            r#"{ "dependencies": { "three": "1" }, "devDependencies": { "vite": "8" } }"#,
        );
        let pack = |facts: &str| write(root, ".daichi/engine/engine.json", facts);
        pack(r#"{ "id": "mine" }"#);
        let found = look(root);
        assert_eq!(found.engine.unwrap().id, "mine");
        assert_eq!(found.client, Some(vite("client", 5173)));
        // One with a page of its own starts that.
        pack(r#"{ "id": "mine", "run": { "cmd": "mine $PORT", "port": 8060 } }"#);
        assert_eq!(look(root).client.unwrap().port(), Some(8060));
        // It joins a game Daichi has open already.
        let mut project = init(root, InitOptions::default()).unwrap();
        assert_eq!(project.engine().id, "mine");
        project.config.run.clear();
        let config = project.config.clone();
        project.save_config(config).unwrap();
        assert!(recognise(&mut project).unwrap());
        assert_eq!(project.config.run["client"].port(), Some(8060));
        assert!(!recognise(&mut project).unwrap(), "nothing is new");
    }

    #[test]
    fn a_file_can_say_which_engine_it_is() {
        assert!(matches("*.uproject", "Game/My.uproject"));
        assert!(matches(
            "ProjectSettings/ProjectVersion.txt",
            "ProjectSettings/ProjectVersion.txt"
        ));
        assert!(!matches(
            "ProjectSettings/ProjectVersion.txt",
            "ProjectVersion.txt"
        ));
        assert!(!matches("*.uproject", "readme.md"));
        assert!(tells_the_engine("client/package.json"));
        assert!(tells_the_engine(".daichi/engine/engine.json"));
        assert!(!tells_the_engine("src/main.ts"));
    }
}
