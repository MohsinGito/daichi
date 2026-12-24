//! What Daichi knows about an engine: the files in its folder, `engines/<id>/` for one Daichi comes
//! with, `.daichi/engine/` for one that a game brings itself. Daichi's own code names no engine; it
//! asks the pack of the project it works on ([`crate::Project::engine`]).

use std::borrow::Cow;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::code_rules::CodeRules;
use crate::config::RunCommand;
use crate::project::META_DIR;
use crate::sources::{source, sources_in};

/// The folder of a game's own pack, in its [`META_DIR`]: the same files as `engines/<id>/`.
pub const OWN: &str = "engine";
/// The file with a pack's facts.
pub const FACTS: &str = "engine.json";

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
    /// Where a game says which version of the engine it is made with.
    #[ts(optional)]
    pub version: Option<EngineVersion>,
    /// Where new files go in a game, when that isn't its `src/` or its top folder.
    #[ts(optional)]
    pub source: Option<String>,
    /// What a distance is counted in.
    pub unit: String,
    /// Where a game's first numbers file goes, when that isn't `tuning/` in its source.
    #[ts(optional)]
    pub tuning: Option<String>,
    /// `run.client` for a game of an engine with a page server of its own.
    #[ts(optional)]
    pub run: Option<RunCommand>,
    /// Endings of the files it keeps its own scenes in: Daichi lists them.
    pub scenes: Vec<String>,
    /// What writes a value the user changed into such a file. It gets `{ text, place, change }` as
    /// JSON and prints the file's new text: `text` is what is in the file, `place` where the thing is
    /// in it (`Player` for `main.level#Player`), and `change` what the engine's side in the page says
    /// (`Hooks.write`).
    #[ts(optional)]
    pub write: Option<EngineCommand>,
    /// The program its games are made with, when a person installs that by themselves.
    #[ts(optional)]
    pub program: Option<EngineProgram>,
    /// How a release is made, when that isn't the `build` script of the game's `package.json`.
    #[ts(optional)]
    pub build: Option<EngineBuild>,
    /// What makes the engine's own file of a character's pictures, when it has no player for the
    /// rig and doesn't read `<id>.sheet.json` itself. Run whenever that was written, and when it was
    /// taken out of the game; `$FILE` in it is the file, from the game's folder.
    #[ts(optional)]
    pub sheet: Option<EngineCommand>,
    /// How many copies of a game may run at once.
    #[ts(optional)]
    pub copies: Option<u32>,
    /// What Daichi can do with a running game: `pause`, `pick`…
    pub can: Vec<String>,
    /// The game its folder was copied from, by name.
    #[ts(optional)]
    pub from: Option<String>,
    /// Why the game's own pack can't be read, in words: Daichi then knows no more than its name.
    #[ts(optional)]
    pub problem: Option<String>,
    /// How its games' code is written, from `code.json`.
    #[serde(skip)]
    pub rules: CodeRules,
    /// Whether it is one Daichi comes with. When it can do nothing with a running game (`can`), its
    /// games are played in the engine itself.
    #[serde(skip_deserializing)]
    pub known: bool,
    /// The game's own folder with it. None for one of Daichi's.
    #[serde(skip_deserializing)]
    #[ts(optional)]
    pub folder: Option<PathBuf>,
}

/// An engine's program on this PC. Daichi finds it and tells `run` and `build` where it is
/// (`DAICHI_ENGINE_PROGRAM`); it never installs one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineProgram {
    /// Its names on the `PATH`, and the places it usually is: `~` is the user's folder, `*` in a
    /// name stands for anything.
    pub find: Vec<String>,
    /// The engine's own page to get it from.
    pub page: String,
}

/// A line of one of the engine's files in a game: the version is the word after `after`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineVersion {
    /// As in [`EnginePack::files`].
    pub file: String,
    pub after: String,
}

/// An engine's own build.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineBuild {
    pub cmd: String,
    /// The folder it fills, from the game's folder.
    pub out: String,
}

/// A command of the engine's, run in the game's folder.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EngineCommand {
    pub cmd: String,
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
            let pack = EnginePack {
                id: id.to_owned(),
                ..EnginePack::default()
            };
            let pack = pack.read().expect("a built-in engine's facts can be read");
            EnginePack {
                known: true,
                ..pack
            }
        })
        .collect()
});

impl EnginePack {
    /// Every engine Daichi has a folder for.
    #[must_use]
    pub fn all() -> &'static [Self] {
        &PACKS
    }

    /// The one Daichi has a folder for by this name.
    #[must_use]
    pub fn known(id: &str) -> Option<&'static Self> {
        PACKS.iter().find(|pack| pack.id == id)
    }

    /// The pack of the game in `root`, whose `project.json` names the engine `id`: the one it has
    /// itself, else Daichi's. An engine nobody has a folder for is only its name: the game opens
    /// and plays, and nothing is said about it.
    #[must_use]
    pub fn load(root: &Path, id: Option<&str>) -> Self {
        let id = id.unwrap_or_default();
        let named = || Self {
            id: id.to_owned(),
            label: if id.is_empty() { "no engine yet" } else { id }.to_owned(),
            unit: "units".to_owned(),
            ..Self::default()
        };
        if let Some(own) = Self::own(root) {
            return own.unwrap_or_else(|problem| Self {
                problem: Some(problem),
                ..named()
            });
        }
        Self::known(id).cloned().unwrap_or_else(named)
    }

    /// The pack a game has itself, or why it can't be read.
    pub(crate) fn own(root: &Path) -> Option<Result<Self, String>> {
        Self::at(&root.join(META_DIR).join(OWN))
    }

    /// The pack in a folder, or why it can't be read. None: there is none.
    #[must_use]
    pub fn at(folder: &Path) -> Option<Result<Self, String>> {
        folder.join(FACTS).is_file().then(|| {
            Self {
                folder: Some(folder.to_owned()),
                ..Self::default()
            }
            .read()
        })
    }

    /// Whether the game has it itself, in its own folder.
    #[must_use]
    pub fn is_own(&self) -> bool {
        self.folder.is_some()
    }

    /// One of its files (`loader/index.ts`), when it has it.
    #[must_use]
    pub fn file(&self, path: &str) -> Option<Cow<'static, str>> {
        match &self.folder {
            Some(folder) => std::fs::read_to_string(folder.join(path))
                .ok()
                .map(Cow::Owned),
            None => {
                source(&format!("engines/{}/{path}", self.id)).map(|(_, text)| Cow::Borrowed(text))
            }
        }
    }

    /// The facts in its folder.
    fn read(&self) -> Result<Self, String> {
        let text = |file: &str| self.file(file).unwrap_or_default();
        let wrong = |file: &str, e: serde_json::Error| format!("{file} can't be read: {e}");
        let mut pack: Self = serde_json::from_str(&text(FACTS)).map_err(|e| wrong(FACTS, e))?;
        if pack.id.is_empty() {
            return Err("engine.json has no \"id\"".to_owned());
        }
        if pack.label.is_empty() {
            pack.label.clone_from(&pack.id);
        }
        if pack.unit.is_empty() {
            "units".clone_into(&mut pack.unit);
        }
        if let Some(rules) = self.file("code.json") {
            pack.rules = serde_json::from_str(&rules).map_err(|e| wrong("code.json", e))?;
        }
        pack.folder.clone_from(&self.folder);
        Ok(pack)
    }

    /// Whether a folder of this name is left out wherever the game's files are looked for.
    #[must_use]
    pub fn skips(&self, folder: &str) -> bool {
        NOT_THE_GAMES.contains(&folder) || self.skip.iter().any(|s| s == folder)
    }

    /// Whether a file is code in the engine's own language.
    #[must_use]
    pub fn is_code(&self, path: &str) -> bool {
        ends_in(path, &self.code)
    }

    /// Whether a file is a scene of the engine's own kind.
    #[must_use]
    pub fn is_scene(&self, path: &str) -> bool {
        !path.starts_with('.') && ends_in(path, &self.scenes)
    }

    /// `levels.first` for its own `levels/first.level`: two folders often have a scene of one name.
    #[must_use]
    pub fn scene_id(&self, path: &str) -> Option<String> {
        let (place, _) = path.rsplit_once('.').filter(|_| self.is_scene(path))?;
        Some(place.replace('/', "."))
    }
}

fn ends_in(path: &str, endings: &[String]) -> bool {
    path.rsplit_once('.')
        .is_some_and(|(_, ending)| endings.iter().any(|e| e == ending))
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
            assert!(!pack.label.is_empty() && pack.known, "{}", pack.id);
            assert_eq!(
                &EnginePack::load(Path::new("/nowhere"), Some(&pack.id)),
                pack
            );
        }
    }

    #[test]
    fn an_engine_nobody_knows_has_its_name() {
        let nowhere = Path::new("/nowhere");
        let pack = EnginePack::load(nowhere, Some("anything"));
        assert_eq!(
            (pack.id.as_str(), pack.label.as_str()),
            ("anything", "anything")
        );
        assert!(!pack.known && pack.can.is_empty());
        assert!(pack.skips("node_modules") && !pack.skips("Library"));
        assert_eq!(EnginePack::load(nowhere, None).label, "no engine yet");
    }

    #[test]
    fn a_game_brings_its_own() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join(".daichi/engine");
        std::fs::create_dir_all(folder.join("link")).unwrap();
        let load = |id| EnginePack::load(dir.path(), Some(id));
        let known = &EnginePack::all()[0];
        assert!(!load(&known.id).is_own());

        std::fs::write(
            folder.join("engine.json"),
            r#"{ "id": "own", "files": ["*.own"], "code": ["gd"],
            "skip": ["Library"], "run": { "cmd": "own-server $PORT", "port": 8060 },
            "build": { "cmd": "own export", "out": "out/web" }, "copies": 1,
            "sheet": { "cmd": "own frames $FILE" } }"#,
        )
        .unwrap();
        std::fs::write(folder.join("link/index.ts"), "// joins").unwrap();
        // It wins over one of Daichi's, whole.
        let pack = load(&known.id);
        assert!(pack.is_own() && !pack.known && pack.can.is_empty());
        assert!(pack.skips("Library") && pack.skips("dist"));
        assert!(pack.is_code("scripts/hero.gd") && !pack.is_code("scripts/hero.png"));
        assert_eq!(pack.run.as_ref().unwrap().port(), Some(8060));
        assert_eq!(pack.sheet.as_ref().unwrap().cmd, "own frames $FILE");
        assert_eq!((pack.label.as_str(), pack.unit.as_str()), ("own", "units"));
        assert_eq!(pack.file("link/index.ts").unwrap(), "// joins");
        assert_eq!(pack.file("loader/index.ts"), None);

        // One that can't be read is only the name, and says why.
        std::fs::write(folder.join("engine.json"), "{ \"id\": \"own\",").unwrap();
        let pack = load("own");
        assert_eq!(pack.label, "own");
        assert!(
            pack.problem
                .unwrap()
                .starts_with("engine.json can't be read")
        );
    }
}
