//! Creating `.daichi/` in a game folder. The game keeps its own files (doc 29).

use std::path::Path;

use crate::config::ProjectConfig;
use crate::error::{Error, Result};
use crate::fsutil;
use crate::project::{CONFIG_FILE, META_DIR, Project};
use crate::recognise;

/// Options for [`init`]. Anything left `None` is found in the folder.
#[derive(Debug, Clone, Default)]
pub struct InitOptions {
    pub name: Option<String>,
    /// The engine's id.
    pub engine: Option<String>,
}

/// A readable project name from the folder name (`wren-hollow` → `Wren Hollow`).
#[must_use]
pub fn name_from_folder(root: &Path) -> String {
    let raw = root
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Untitled game");
    raw.split(['-', '_', ' '])
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            chars.next().map_or_else(String::new, |first| {
                first.to_uppercase().chain(chars).collect::<String>()
            })
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Turns `root` into a Daichi project: writes `project.json` and `.daichi/.gitignore`. Never
/// overwrites existing files.
pub fn init(root: &Path, options: InitOptions) -> Result<Project> {
    let meta = root.join(META_DIR);
    let config_path = meta.join(CONFIG_FILE);
    if config_path.exists() {
        return Err(Error::AlreadyInitialized(root.to_owned()));
    }
    let name = options.name.unwrap_or_else(|| name_from_folder(root));
    let mut config = ProjectConfig::new(name);
    let found = recognise::look(root);
    config.engine = options
        .engine
        .or_else(|| found.engine.map(|engine| engine.id.clone()));
    config.gate = gate(root, &found.folder);
    config
        .run
        .extend(found.client.map(|run| ("client".to_owned(), run)));

    fsutil::write_json(&config_path, &config)?;
    write_if_missing(&meta.join(".gitignore"), "local/\n")?;
    Project::open(root)
}

fn write_if_missing(path: &Path, text: &str) -> Result<()> {
    if path.exists() {
        return Ok(());
    }
    fsutil::write_atomic(path, text.as_bytes())
}

/// The game's own checks: the scripts of its `package.json`, or of the one its page has.
fn gate(root: &Path, folder: &str) -> Vec<String> {
    let scripts = |dir: &Path| -> Vec<String> {
        let package: serde_json::Value =
            fsutil::read_json(&dir.join("package.json")).unwrap_or_default();
        let runner = recognise::runner(dir);
        ["typecheck", "test", "build"]
            .into_iter()
            .filter(|script| package["scripts"].get(script).is_some())
            .map(|script| format!("{runner} {script}"))
            .collect()
    };
    let own = scripts(root);
    if !own.is_empty() || folder.is_empty() {
        return own;
    }
    let folder = folder.trim_end_matches('/');
    scripts(&root.join(folder))
        .into_iter()
        .map(|cmd| format!("cd {folder} && {cmd}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn init_creates_project_and_refuses_twice() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("frost-tale");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(
            root.join("package.json"),
            r#"{ "scripts": { "dev": "vite", "test": "vitest" }, "dependencies": { "three": "1" },
                "devDependencies": { "vite": "8" } }"#,
        )
        .unwrap();

        let project = init(&root, InitOptions::default()).unwrap();
        assert_eq!(project.config.name, "Frost Tale");
        assert_eq!(project.engine().id, "three");
        assert_eq!(project.config.gate, vec!["npm run test".to_owned()]);
        assert_eq!(project.config.run["client"].to_string(), "Vite");
        assert_eq!(project.config.run["client"].port(), Some(5173));
        assert!(root.join(".daichi/.gitignore").is_file());
        assert!(matches!(
            init(&root, InitOptions::default()),
            Err(Error::AlreadyInitialized(_))
        ));
        // Ancestors of the path given, not canonicalized (macOS temp dirs sit under a symlink).
        std::fs::create_dir_all(root.join(".daichi/local/x")).unwrap();
        assert_eq!(
            Project::find_root(&root.join(".daichi/local/x")).unwrap(),
            root
        );
    }
}
