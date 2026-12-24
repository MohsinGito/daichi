//! What Daichi knows about an engine: the facts in its folder (`engines/<id>/`). Daichi's own code
//! names no engine; it asks the pack of the project it works on ([`crate::Project::engine`]).

use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::code_rules::CodeRules;
use crate::config::RunCommand;
use crate::sources::{source, sources_in};

/// `engine.json` and `code.json` in an engine's folder; `engines/README.md` explains each fact.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(default)]
#[ts(export)]
pub struct EnginePack {
    /// As `project.json` writes it. Empty while the project names no engine.
    pub id: String,
    /// What people call it.
    pub label: String,
    /// `2d`, `3d`: what it is for.
    pub dimensions: Vec<String>,
    /// npm packages that say a game uses it.
    pub packages: Vec<String>,
    /// Files that say a game uses it, by path in the game's folder; `*` stands for any name.
    pub files: Vec<String>,
    /// Endings of its code files, besides TypeScript and JavaScript.
    pub code: Vec<String>,
    /// Folders it fills by itself.
    pub skip: Vec<String>,
    /// What a distance is counted in.
    pub unit: String,
    /// Where a game's first numbers file goes, when that isn't `tuning/` in its source.
    #[ts(optional)]
    pub tuning: Option<String>,
    /// `run.client` for a game of an engine with a page server of its own.
    #[ts(optional)]
    pub run: Option<RunCommand>,
    /// How a release is made, when that isn't the `build` script of the game's `package.json`.
    #[ts(optional)]
    pub build: Option<EngineBuild>,
    /// How many copies of a game may run at once.
    #[ts(optional)]
    pub copies: Option<u32>,
    /// What Daichi can do with a running game: `pause`, `pick`…
    pub can: Vec<String>,
    /// How its games' code is written, from `code.json`.
    #[serde(skip)]
    pub rules: CodeRules,
}

/// An engine's own build.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineBuild {
    pub cmd: String,
    /// The folder it fills, from the game's page folder.
    pub out: String,
}

/// Folders no game keeps its own files in: installed packages, builds, caches, tools.
const NOT_THE_GAMES: [&str; 13] = [
    ".git",
    "node_modules",
    "dist",
    "build",
    "target",
    "coverage",
    ".vite",
    ".next",
    ".turbo",
    ".cache",
    ".claude",
    ".agents",
    ".idea",
];

static PACKS: LazyLock<Vec<EnginePack>> = LazyLock::new(|| {
    sources_in("engines/")
        .filter_map(|(path, _)| path.strip_suffix("/engine.json"))
        .map(|id| {
            EnginePack::read(|file| Some(source(&format!("engines/{id}/{file}"))?.1))
                .expect("a built-in engine's facts can be read")
                .expect("it has an engine.json")
        })
        .collect()
});

impl EnginePack {
    /// Every engine Daichi has a folder for.
    #[must_use]
    pub fn all() -> &'static [Self] {
        &PACKS
    }

    /// The pack of the engine `project.json` names. One Daichi has no folder for is only its name:
    /// the game opens and plays, and nothing is said about it.
    #[must_use]
    pub fn load(id: Option<&str>) -> Self {
        let id = id.unwrap_or_default();
        PACKS
            .iter()
            .find(|pack| pack.id == id)
            .cloned()
            .unwrap_or_else(|| Self {
                id: id.to_owned(),
                label: if id.is_empty() { "no engine yet" } else { id }.to_owned(),
                unit: "units".to_owned(),
                ..Self::default()
            })
    }

    /// The pack in a folder, from its files by name. None when it has no `engine.json`.
    fn read<'a>(file: impl Fn(&str) -> Option<&'a str>) -> serde_json::Result<Option<Self>> {
        let Some(facts) = file("engine.json") else {
            return Ok(None);
        };
        let mut pack: Self = serde_json::from_str(facts)?;
        if pack.unit.is_empty() {
            "units".clone_into(&mut pack.unit);
        }
        if let Some(rules) = file("code.json") {
            pack.rules = serde_json::from_str(rules)?;
        }
        Ok(Some(pack))
    }

    /// Whether a folder of this name is left out wherever the game's files are looked for.
    #[must_use]
    pub fn skips(&self, folder: &str) -> bool {
        NOT_THE_GAMES.contains(&folder) || self.skip.iter().any(|s| s == folder)
    }

    /// Whether a file is code in the engine's own language.
    #[must_use]
    pub fn is_code(&self, path: &str) -> bool {
        path.rsplit_once('.')
            .is_some_and(|(_, ending)| self.code.iter().any(|c| c == ending))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_is_an_engine() {
        assert_ne!(EnginePack::all(), []);
        for pack in EnginePack::all() {
            assert!(
                source(&format!("engines/{}/engine.json", pack.id)).is_some(),
                "{} is in a folder of another name",
                pack.id
            );
            assert!(
                !pack.label.is_empty() && !pack.can.is_empty(),
                "{}",
                pack.id
            );
            assert_eq!(&EnginePack::load(Some(&pack.id)), pack);
        }
    }

    #[test]
    fn an_engine_nobody_knows_has_its_name() {
        let pack = EnginePack::load(Some("anything"));
        assert_eq!(
            (pack.id.as_str(), pack.label.as_str()),
            ("anything", "anything")
        );
        assert_eq!(pack.can, Vec::<String>::new());
        assert!(pack.skips("node_modules") && !pack.skips("Library"));
        assert_eq!(EnginePack::load(None).label, "no engine yet");
    }

    #[test]
    fn reads_the_facts_of_an_engine_that_is_no_page_on_npm() {
        let facts = r#"{ "id": "own", "label": "Own", "files": ["*.own"], "code": ["gd"],
            "skip": ["Library"], "run": { "cmd": "own-server $PORT", "port": 8060 },
            "build": { "cmd": "own export", "out": "out/web" }, "copies": 1 }"#;
        let pack = EnginePack::read(|file| (file == "engine.json").then_some(facts))
            .unwrap()
            .unwrap();
        assert!(pack.skips("Library") && pack.skips("dist"));
        assert!(pack.is_code("scripts/hero.gd") && !pack.is_code("scripts/hero.png"));
        assert_eq!(pack.run.unwrap().port(), Some(8060));
        assert_eq!(pack.unit, "units");
        assert_eq!(EnginePack::read(|_| None).unwrap(), None);
    }
}
