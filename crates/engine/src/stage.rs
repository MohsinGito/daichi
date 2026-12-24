//! What Daichi's own stage needs to draw a scene, actor or screen without the game's dev server:
//! every content file by the name edits and the live link use for it, and the characters to load.

use std::collections::BTreeMap;

use daichi_project::content::{self, ContentKind};
use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::content_files;

/// The game's content for `contentFromFiles` on the stage.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct StageContent {
    /// The engine's id: the stage draws with `engines/<id>/stage.ts`.
    pub engine: String,
    /// By name (`/src/hero.actor.json`): a file's JSON, or a CSV's text.
    #[ts(type = "Record<string, unknown>")]
    pub files: BTreeMap<String, Value>,
    /// The rigged characters' files (`src/characters/wren.rig.json`), from the project's folder.
    /// They are big, so the stage loads the ones it draws.
    pub rigs: Vec<String>,
    /// The folder the files name pictures from (`public/`).
    pub served: String,
}

/// Reads the project's content for the stage.
#[must_use]
pub fn content(project: &Project) -> StageContent {
    let mut files = BTreeMap::new();
    let mut rigs = Vec::new();
    for rel in content_files::files(project) {
        let path = project.root().join(&rel);
        let value = match content::classify(&rel).map(|f| f.kind) {
            Some(ContentKind::Rig) => {
                rigs.push(rel);
                continue;
            }
            Some(ContentKind::Sheet) => continue,
            Some(_) if path.extension().is_some_and(|e| e == "csv") => {
                std::fs::read_to_string(&path).ok().map(Value::String)
            }
            _ => fsutil::read_json(&path).ok(),
        };
        if let Some(value) = value {
            files.insert(content::name_of(&rel), value);
        }
    }
    StageContent {
        engine: project.engine().id.clone(),
        files,
        rigs,
        served: content_files::served(project),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_games_files() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        for (file, text) in [
            ("src/hero.actor.json", r#"{"root":{}}"#),
            ("src/wren.rig.json", "{}"),
            ("src/economy/curves/xp.csv", "level,xp\n1,5\n"),
            ("src/data.json", "{}"),
        ] {
            let path = dir.path().join(file);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        let c = content(&project);
        let names: Vec<_> = c.files.keys().map(String::as_str).collect();
        assert_eq!(
            names,
            ["/src/economy/curves/xp.csv", "/src/hero.actor.json"]
        );
        assert_eq!(c.files["/src/economy/curves/xp.csv"], "level,xp\n1,5\n");
        assert_eq!(c.rigs, ["src/wren.rig.json"]);
    }
}
