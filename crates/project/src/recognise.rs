//! Which engine a game's folder is, and how its page starts. Looked at while `project.json` names
//! no engine: when a project is made, when one without an engine is opened, and when an engine is
//! installed in it. The answer is written in `project.json`, and from then on only that counts.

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
    pub engine: Option<&'static EnginePack>,
    /// The folder the engine is in, from the root with a trailing `/`.
    pub folder: String,
    /// How the game's page starts.
    pub client: Option<RunCommand>,
}

/// Looks for an engine in `root` and the folders in it, the nearest first.
#[must_use]
pub fn look(root: &Path) -> Found {
    let folders = folders(root);
    let found = folders.iter().find_map(|dir| {
        let engine = EnginePack::all().iter().find(|pack| uses(dir, pack))?;
        Some((dir, engine))
    });
    let relative = |dir: &Path| {
        fsutil::relative_slash(root, dir)
            .filter(|rel| !rel.is_empty())
            .map_or_else(String::new, |rel| format!("{rel}/"))
    };
    match found {
        Some((dir, engine)) => Found {
            engine: Some(engine),
            folder: relative(dir),
            client: engine.run.clone().or_else(|| page(dir, &relative(dir))),
        },
        None => folders
            .iter()
            .find_map(|dir| {
                Some(Found {
                    engine: None,
                    folder: relative(dir),
                    client: Some(page(dir, &relative(dir))?),
                })
            })
            .unwrap_or_default(),
    }
}

/// Writes the engine in `project.json`, and how its page starts when nothing says so yet. False
/// when it names an engine already, or none is found.
pub fn recognise(project: &mut Project) -> Result<bool> {
    if project.config.engine.is_some() {
        return Ok(false);
    }
    let found = look(project.root());
    let Some(engine) = found.engine else {
        return Ok(false);
    };
    // As it is on disk now: an agent may be writing in it too.
    project.reload()?;
    let mut config = project.config.clone();
    config.engine = Some(engine.id.clone());
    if let Some(client) = found.client {
        config.run.entry("client".to_owned()).or_insert(client);
    }
    project.save_config(config)?;
    Ok(true)
}

/// Whether a change to this file can say which engine a game uses.
#[must_use]
pub fn tells_the_engine(rel: &str) -> bool {
    matches("package.json", rel)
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
        || pack.files.iter().any(|pattern| {
            let (above, name) = pattern.rsplit_once('/').unwrap_or(("", pattern));
            std::fs::read_dir(dir.join(above))
                .into_iter()
                .flatten()
                .flatten()
                .any(|e| matches(name, &e.file_name().to_string_lossy()))
        })
}

/// Whether the last names of `path` are `pattern`; one `*` in a name stands for anything.
fn matches(pattern: &str, path: &str) -> bool {
    let mut path = path.rsplit('/');
    pattern.rsplit('/').all(|wanted| {
        path.next()
            .is_some_and(|name| match wanted.split_once('*') {
                Some((start, end)) => {
                    name.len() >= start.len() + end.len()
                        && name.starts_with(start)
                        && name.ends_with(end)
                }
                None => name == wanted,
            })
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
        assert!(!tells_the_engine("src/main.ts"));
    }
}
