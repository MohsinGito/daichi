//! `.daichi/project.json`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// What Daichi starts for a [`RunCommand`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(
    untagged,
    expecting = "a program in `run` says \"vite\": \"<folder>\" or \"cmd\": \"<command>\""
)]
#[ts(export)]
pub enum Start {
    /// The game's page is on Vite, in this folder of the project (`.`, `client`). Daichi starts
    /// the Vite installed there itself, with its link to the running game.
    Vite { vite: String },
    /// Any other command. `$PORT` in it is the port Daichi gives it.
    Cmd {
        cmd: String,
        /// The folder of the project it runs in.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        cwd: Option<String>,
    },
}

/// A program Daichi runs for the game (its page, a backend).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct RunCommand {
    #[serde(flatten)]
    #[ts(flatten)]
    pub start: Start,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub port: Option<u16>,
    /// Full URL when it isn't `http://localhost:<port>`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub url: Option<String>,
}

/// The port Vite takes when nobody says one.
const VITE_PORT: u16 = 5173;

impl RunCommand {
    /// The port it answers on: the one `project.json` says, or Vite's own.
    #[must_use]
    pub fn port(&self) -> Option<u16> {
        self.port
            .or_else(|| matches!(self.start, Start::Vite { .. }).then_some(VITE_PORT))
    }

    /// The folder it runs in, from the project's root with a trailing `/` (`client/`, or empty).
    #[must_use]
    pub fn folder(&self) -> String {
        let at = match &self.start {
            Start::Vite { vite } => vite.as_str(),
            Start::Cmd { cwd, .. } => cwd.as_deref().unwrap_or_default(),
        };
        let at = at.trim_start_matches("./").trim_matches('/');
        if at.is_empty() || at == "." {
            String::new()
        } else {
            format!("{at}/")
        }
    }
}

/// What a person reads: `npm run server`, `Vite`, `Vite in client/`.
impl std::fmt::Display for RunCommand {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match &self.start {
            Start::Cmd { cmd, .. } => f.write_str(cmd),
            Start::Vite { .. } => match self.folder().as_str() {
                "" => f.write_str("Vite"),
                folder => write!(f, "Vite in {folder}"),
            },
        }
    }
}

/// The reference resolution UI is authored at, and how it scales (doc 04, canvas scaling).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Design {
    pub width: f64,
    pub height: f64,
    /// 0 follows width, 1 follows height, 0.5 blends.
    #[serde(default = "default_match")]
    pub r#match: f64,
}

fn default_match() -> f64 {
    0.5
}

impl Default for Design {
    fn default() -> Self {
        Self {
            width: 720.0,
            height: 1280.0,
            r#match: default_match(),
        }
    }
}

impl Design {
    /// UI scale on a screen of `w`×`h` pixels: `(w/width)^(1-match) * (h/height)^match`.
    #[must_use]
    pub fn scale(&self, w: f64, h: f64) -> f64 {
        let m = self.r#match.clamp(0.0, 1.0);
        (w / self.width).powf(1.0 - m) * (h / self.height).powf(m)
    }
}

/// Where the game keeps its own asset files.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AssetFolders {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub images: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub audio: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub models: Option<String>,
    /// Packed sprite sheets made from the images folder (`daichi art pack`). Unset: a
    /// `SpriteSheets` folder beside the images folder.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub sheets: Option<String>,
}

/// `.daichi/project.json`. Unknown keys are kept, so saving never drops a game's own settings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ProjectConfig {
    pub name: String,
    /// The engine's id: its folder's name in `engines/`, or any other engine's. Unset while nobody
    /// has chosen one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub engine: Option<String>,
    /// The programs Daichi runs for the game, by name. `client` is the one with the game's page.
    #[serde(default)]
    pub run: BTreeMap<String, RunCommand>,
    /// The game's gate: typecheck, tests, build. Run in order; the first failure stops it.
    #[serde(default)]
    pub gate: Vec<String>,
    #[serde(default)]
    pub design: Design,
    #[serde(default = "default_devices")]
    pub devices: Vec<String>,
    #[serde(default)]
    pub assets: AssetFolders,
    /// Extra docs agents may read (the game's own `CLAUDE.md`, etc.).
    #[serde(default)]
    pub docs: Vec<String>,
    #[serde(flatten)]
    #[ts(skip)]
    pub extra: serde_json::Map<String, serde_json::Value>,
}

/// The default device list: two phones, a tall Android, a tablet and a desktop.
#[must_use]
pub fn default_devices() -> Vec<String> {
    [
        "iphone-se",
        "iphone-15",
        "pixel-8",
        "ipad-mini",
        "desktop-1080",
    ]
    .into_iter()
    .map(str::to_owned)
    .collect()
}

impl ProjectConfig {
    #[must_use]
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            engine: None,
            run: BTreeMap::new(),
            gate: Vec::new(),
            design: Design::default(),
            devices: default_devices(),
            assets: AssetFolders::default(),
            docs: Vec::new(),
            extra: serde_json::Map::new(),
        }
    }

    /// The program with the game's page.
    #[must_use]
    pub fn client(&self) -> Option<&RunCommand> {
        self.run.get("client")
    }

    /// The folder the game's page is made in, from the project's root with a trailing `/`
    /// (`client/`, or empty): its `package.json`, its `public/` and its build are there.
    #[must_use]
    pub fn page_folder(&self) -> String {
        self.client().map(RunCommand::folder).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(json: &str) -> Result<ProjectConfig, serde_json::Error> {
        serde_json::from_str(json)
    }

    #[test]
    fn parses_doc_example_and_keeps_unknown_keys() {
        let config = parse(
            r#"{
          "name": "Wren Hollow", "engine": "anything",
          "run": { "client": { "vite": "./client/", "port": 5202 },
                   "server": { "cmd": "bun run server", "cwd": "server" } },
          "gate": ["bun run typecheck"],
          "design": { "width": 720, "height": 1280, "match": 0.5 },
          "devices": ["iphone-se"],
          "custom": { "keep": true }
        }"#,
        )
        .unwrap();
        assert_eq!(config.engine.as_deref(), Some("anything"));
        assert_eq!(config.page_folder(), "client/");
        assert_eq!(config.run["client"].port(), Some(5202));
        assert_eq!(config.run["client"].to_string(), "Vite in client/");
        assert_eq!(config.run["server"].folder(), "server/");
        assert_eq!(config.run["server"].port(), None);
        let back = serde_json::to_value(&config).unwrap();
        assert_eq!(back["custom"]["keep"], true);
        assert_eq!(back["run"]["server"]["cmd"], "bun run server");
        assert_eq!(back["run"]["client"]["vite"], "./client/");
    }

    #[test]
    fn a_program_is_a_vite_folder_or_a_command() {
        let config = parse(r#"{ "name": "A", "run": { "client": { "vite": "." } } }"#).unwrap();
        assert_eq!(config.engine, None);
        assert_eq!(config.page_folder(), "");
        assert_eq!(config.run["client"].port(), Some(5173));
        let error = parse(r#"{ "name": "A", "run": { "client": { "port": 1 } } }"#).unwrap_err();
        assert!(
            error.to_string().contains(r#""vite": "<folder>""#),
            "{error}"
        );
    }
}
