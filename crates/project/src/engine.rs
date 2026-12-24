//! The engines Daichi has a folder for (`engines/<id>/`), and which of them a game uses.

use std::path::Path;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::config::Engine;
use crate::fsutil;
use crate::project::Project;
use crate::sources::sources_in;

/// What an engine's folder says about it (`engines/<id>/engine.json`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct EnginePack {
    pub id: String,
    /// What people call it (`Three.js`).
    pub label: String,
    /// The npm packages that say a game uses it.
    pub packages: Vec<String>,
}

static PACKS: LazyLock<Vec<EnginePack>> = LazyLock::new(|| {
    sources_in("engines/")
        .filter(|(path, _)| path.ends_with("/engine.json"))
        .map(|(_, text)| serde_json::from_str(text).expect("engine.json has its facts"))
        .collect()
});

impl EnginePack {
    /// Every engine Daichi has a folder for.
    #[must_use]
    pub fn all() -> &'static [Self] {
        &PACKS
    }

    /// The engine of a project: the one its `project.json` names, else the one its `package.json`
    /// lists (a project made before its engine was installed).
    #[must_use]
    pub fn of(project: &Project) -> Option<&'static Self> {
        match project.config.engine {
            Engine::Other => Self::in_folder(project.root()),
            engine => PACKS.iter().find(|p| p.id == engine.id()),
        }
    }

    /// The engine whose package a folder's `package.json` lists.
    #[must_use]
    pub fn in_folder(root: &Path) -> Option<&'static Self> {
        let pkg: serde_json::Value = fsutil::read_json(&root.join("package.json")).ok()?;
        let lists = |name: &String| {
            ["dependencies", "devDependencies"]
                .iter()
                .any(|group| pkg.get(group).and_then(|g| g.get(name)).is_some())
        };
        PACKS.iter().find(|p| p.packages.iter().any(lists))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::init::{InitOptions, init};

    #[test]
    fn a_folder_is_an_engine() {
        for pack in EnginePack::all() {
            assert!(
                sources_in(&format!("engines/{}/", pack.id)).any(|(path, _)| path == "engine.json"),
                "{} is in a folder of another name",
                pack.id
            );
        }
    }

    #[test]
    fn finds_an_engine_installed_after_the_project_was_made() {
        let dir = tempfile::tempdir().unwrap();
        let project = init(dir.path(), InitOptions::default()).unwrap();
        assert_eq!(EnginePack::of(&project), None);
        std::fs::write(
            dir.path().join("package.json"),
            r#"{ "dependencies": { "three": "1" } }"#,
        )
        .unwrap();
        assert_eq!(
            EnginePack::of(&project).map(|p| p.id.as_str()),
            Some("three")
        );
    }
}
