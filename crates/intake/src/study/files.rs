//! What a study agent saved about a game, in `study/` of the game's folder (or of a part's):
//!
//! ```text
//! study/game.json        pitch, who it's for, stats, what it does well and gets wrong, now
//! study/<area>.json      one per area: status, summary, facts, missing, blocks (drawings)
//! study/characters.json  the roster, with tags to filter by
//! ```
//!
//! Daichi checks none of it: it draws what parses and names what didn't (`problems`), so the agent
//! sees it (`daichi ref page`) and the user sees a quiet note. Paths in it (`shot`, `clip`,
//! `picture`, `file`, `reel`, and `cite` when it is a file) are relative to the game's folder or
//! a part's, or to the project; they come back project-relative.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub use daichi_engine::blocks::{
    Bar, Block, FlowNode, GraphEdge, GraphNode, Mark, Person, Point, Row, Span, Stat, Step,
    StripItem, Swatch, TimelineItem,
};
use daichi_engine::blocks::{blocks_of, list_of, read_value, str_of, text_of};
use daichi_project::{Project, fsutil};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

use crate::bank::AREAS;
use crate::sources::{self, Source};

/// The study's folder inside a game's (or a part's) folder.
pub const DIR: &str = "study";
const GAME: &str = "game.json";
const CHARACTERS: &str = "characters.json";

/// Keys whose value is a file (or a list of files) the page shows.
const FILE_KEYS: &[&str] = &["shot", "clip", "picture", "file", "reel"];

/// One fact and where it came from (a screen, a clip second, a page, a table, a link).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Fact {
    pub text: String,
    #[serde(default)]
    pub cite: String,
    /// The cited file, project-relative (`…/shots/05.jpg`, `…/media/clips/raid.mp4@3.2`), when
    /// the cite is one.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

/// A fact as written: `{ "text", "cite" }` or a plain line.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
enum FactIn {
    Full(Fact),
    Line(String),
}

impl From<FactIn> for Fact {
    fn from(f: FactIn) -> Self {
        match f {
            FactIn::Full(f) => f,
            FactIn::Line(text) => Self {
                text,
                cite: String::new(),
                at: None,
            },
        }
    }
}

fn opt_text<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    Ok(match Value::deserialize(d)? {
        Value::Null => None,
        v => Some(text_of(&v)),
    })
}

fn text_map<'de, D: Deserializer<'de>>(d: D) -> Result<BTreeMap<String, String>, D::Error> {
    let m = BTreeMap::<String, Value>::deserialize(d)?;
    Ok(m.into_iter().map(|(k, v)| (k, text_of(&v))).collect())
}

// ---------------------------------------------------------------------------------------------
// game.json

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum VerdictKind {
    Good,
    Bad,
}

/// Something the game does well or gets wrong, and how it's known.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Verdict {
    pub kind: VerdictKind,
    pub text: String,
    /// How it's known: "seen in play", "players say", "measured".
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub how: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shot: Option<String>,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

/// `study/game.json`: the top of the game's page.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GameHead {
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pitch: Option<String>,
    /// Who it's for.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub made_for: Option<String>,
    /// Genre, platform, studio… as short words.
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub stats: Vec<Stat>,
    #[serde(default)]
    pub verdicts: Vec<Verdict>,
    /// The pictures at the top of the page, project-relative.
    #[serde(default)]
    pub reel: Vec<String>,
    /// What the study is doing now.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub now: Option<String>,
}

// ---------------------------------------------------------------------------------------------
// Areas

/// How far an area of a game is known.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum AreaLight {
    /// The study wrote what it learned.
    Learned,
    /// The study says it is reading it.
    Reading,
    /// Tools found material for it; nobody read it yet.
    Found,
    /// Nothing yet.
    None,
}

/// One section of the game's page: one of the nine areas, or another the study added.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AreaPage {
    pub id: String,
    pub name: String,
    pub light: AreaLight,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    pub facts: Vec<Fact>,
    /// What was looked for and not found.
    pub missing: Vec<String>,
    pub blocks: Vec<Block>,
    /// The file it was read from, project-relative.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
}

// ---------------------------------------------------------------------------------------------
// Characters

/// One character of the roster.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Character {
    pub name: String,
    /// Its line or team (`Zapup`): characters of a group show together.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    /// Its place in the group (an evolution step).
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<f64>,
    /// What to filter by (`element: Water`, `rarity: Gold`).
    #[serde(default, deserialize_with = "text_map")]
    pub tags: BTreeMap<String, String>,
    #[ts(optional)]
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "opt_text"
    )]
    pub text: Option<String>,
    /// How a player gets it.
    #[ts(optional)]
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "opt_text"
    )]
    pub how: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<String>,
    /// Its decoded skeleton's folder (`anim/spine/export/<rig>`), when it has one.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rig: Option<String>,
    #[serde(default)]
    pub stats: Vec<Bar>,
    #[serde(default)]
    pub cite: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

/// `study/characters.json`, read: its section of the page and the roster.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Roster {
    pub summary: Option<String>,
    pub blocks: Vec<Block>,
    /// Tags to filter by, in order.
    pub facets: Vec<String>,
    pub characters: Vec<Character>,
}

// ---------------------------------------------------------------------------------------------
// Reading

/// Everything a game's study saved, read from its parts (the game first).
#[derive(Debug, Clone, Default)]
pub struct Saved {
    pub head: GameHead,
    /// The nine areas in order, then the others the study added.
    pub areas: Vec<AreaPage>,
    pub roster: Roster,
    /// What didn't parse, as "study/economy.json: block 2 (flow): missing field sinks".
    pub problems: Vec<String>,
}

/// Finds the files a study names.
pub struct Resolver {
    root: PathBuf,
    /// The parts' folders, project-relative, the game first.
    dirs: Vec<String>,
}

impl Resolver {
    #[must_use]
    pub fn new(project: &Project, parts: &[&Source]) -> Self {
        Self {
            root: project.root().to_path_buf(),
            dirs: parts
                .iter()
                .map(|p| sources::rel(project, &sources::reference_dir(project).join(&p.id)))
                .collect(),
        }
    }

    /// The project-relative file `written` names (`shots/05.jpg`, `media/clips/raid.mp4@3.2`),
    /// with its `@` part kept. `None` for links, tables and what isn't there.
    #[must_use]
    pub fn find(&self, written: &str) -> Option<String> {
        let w = written.trim();
        if w.is_empty() || w.contains("://") {
            return None;
        }
        let (path, at) = match w.rsplit_once('@') {
            Some((p, t)) if !p.is_empty() => (p, Some(t)),
            _ => (w, None),
        };
        let path = path.trim_start_matches("./").trim_start_matches('/');
        if path.split('/').any(|c| c == "..") {
            return None;
        }
        let found = self
            .dirs
            .iter()
            .map(|d| format!("{d}/{path}"))
            .chain(std::iter::once(path.to_owned()))
            .find(|p| self.root.join(p).exists())?;
        Some(match at {
            Some(t) => format!("{found}@{t}"),
            None => found,
        })
    }

    fn resolve(&self, v: &mut Value) {
        match v {
            Value::Object(o) => {
                let at = o
                    .get("cite")
                    .and_then(Value::as_str)
                    .and_then(|c| self.find(c));
                if let Some(at) = at {
                    o.insert("at".to_owned(), Value::String(at));
                }
                for (k, x) in o.iter_mut() {
                    if FILE_KEYS.contains(&k.as_str()) {
                        self.resolve_file(x);
                    } else {
                        self.resolve(x);
                    }
                }
            }
            Value::Array(a) => a.iter_mut().for_each(|x| self.resolve(x)),
            _ => {}
        }
    }

    fn resolve_file(&self, v: &mut Value) {
        match v {
            Value::String(s) => {
                if let Some(found) = self.find(s) {
                    *s = found;
                }
            }
            Value::Array(a) => a.iter_mut().for_each(|x| self.resolve_file(x)),
            other => self.resolve(other),
        }
    }
}

/// One area file, read (its light set from what it says).
fn area_of(
    id: &str,
    name: &str,
    o: &Map<String, Value>,
    file: String,
    problems: &mut Vec<String>,
) -> AreaPage {
    let label = format!("study/{id}.json");
    let facts: Vec<Fact> = list_of::<FactIn>(o, "facts", &label, problems)
        .into_iter()
        .map(Fact::from)
        .filter(|f| !f.text.trim().is_empty())
        .collect();
    let summary = str_of(o, "summary");
    let blocks = blocks_of(o, &label, problems);
    let status = str_of(o, "status").map(|s| s.to_ascii_lowercase());
    let light = match status.as_deref() {
        Some("reading") => AreaLight::Reading,
        _ if summary.is_some() || !facts.is_empty() || !blocks.is_empty() => AreaLight::Learned,
        _ => AreaLight::None,
    };
    AreaPage {
        id: id.to_owned(),
        name: str_of(o, "title").unwrap_or_else(|| name.to_owned()),
        light,
        summary,
        facts,
        missing: list_of(o, "missing", &label, problems),
        blocks,
        file: Some(file),
    }
}

/// What a game's study saved, from its parts (the game first: its files win).
#[must_use]
pub fn read(project: &Project, parts: &[&Source]) -> Saved {
    let resolver = Resolver::new(project, parts);
    let mut out = Saved::default();
    let mut head: Option<GameHead> = None;
    let mut written: BTreeMap<String, AreaPage> = BTreeMap::new();
    let mut extra: Vec<String> = Vec::new();
    let mut roster: Option<Roster> = None;
    for part in parts {
        let dir = sources::reference_dir(project).join(&part.id);
        migrate(&dir);
        let study = dir.join(DIR);
        let rel = |name: &str| sources::rel(project, &study.join(name));
        let problems = &mut out.problems;
        if head.is_none()
            && let Some(mut v) = read_value(&study.join(GAME), problems, "study/game.json")
        {
            resolver.resolve(&mut v);
            match serde_json::from_value::<GameHead>(v) {
                Ok(h) => head = Some(h),
                Err(e) => problems.push(format!("study/game.json: {e}")),
            }
        }
        if roster.is_none()
            && let Some(mut v) =
                read_value(&study.join(CHARACTERS), problems, "study/characters.json")
        {
            resolver.resolve(&mut v);
            roster = Some(roster_of(&v, problems));
        }
        let mut files: Vec<PathBuf> = std::fs::read_dir(&study)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|e| e == "json"))
            .collect();
        files.sort();
        for path in files {
            let Some(id) = path.file_stem().and_then(|s| s.to_str()).map(str::to_owned) else {
                continue;
            };
            if [GAME, CHARACTERS]
                .iter()
                .any(|f| f.strip_suffix(".json") == Some(id.as_str()))
                || written.contains_key(&id)
            {
                continue;
            }
            let label = format!("study/{id}.json");
            let Some(mut v) = read_value(&path, problems, &label) else {
                continue;
            };
            resolver.resolve(&mut v);
            let Some(o) = v.as_object() else {
                problems.push(format!("{label}: not an object"));
                continue;
            };
            let name = AREAS
                .iter()
                .find(|a| a.id == id)
                .map_or(id.as_str(), |a| a.name);
            let page = area_of(&id, name, o, rel(&format!("{id}.json")), problems);
            if !AREAS.iter().any(|a| a.id == id) {
                extra.push(id.clone());
            }
            written.insert(id, page);
        }
    }
    out.head = head.unwrap_or_default();
    out.roster = roster.unwrap_or_default();
    let mut areas: Vec<AreaPage> = AREAS
        .iter()
        .map(|info| {
            let mut page = written.remove(info.id).unwrap_or_else(|| AreaPage {
                id: info.id.to_owned(),
                name: info.name.to_owned(),
                light: AreaLight::None,
                summary: None,
                facts: Vec::new(),
                missing: Vec::new(),
                blocks: Vec::new(),
                file: None,
            });
            if page.light == AreaLight::None && parts.iter().any(|p| p.evidence(info.id) > 0) {
                page.light = AreaLight::Found;
            }
            page
        })
        .collect();
    areas.extend(extra.iter().filter_map(|id| written.remove(id)));
    out.areas = areas;
    out
}

fn roster_of(v: &Value, problems: &mut Vec<String>) -> Roster {
    let label = "study/characters.json";
    let Some(o) = v.as_object() else {
        problems.push(format!("{label}: not an object"));
        return Roster::default();
    };
    Roster {
        summary: str_of(o, "summary"),
        blocks: blocks_of(o, label, problems),
        facets: list_of(o, "facets", label, problems),
        characters: list_of(o, "characters", label, problems),
    }
}

// ---------------------------------------------------------------------------------------------
// The first Study's files

/// Moves a folder's first-Study files into `study/` once: `xray.json` (areas) and the
/// `characters.json` that named rigs (`{ "<rig>": { "name", "role" } }`).
pub fn migrate(dir: &Path) {
    let study = dir.join(DIR);
    let xray = dir.join("xray.json");
    if xray.is_file() && !study.is_dir() {
        let Ok(v) = fsutil::read_json::<Value>(&xray) else {
            return;
        };
        if let Some(areas) = v.get("areas").and_then(Value::as_object) {
            for (id, a) in areas {
                if id.is_empty() || id.contains(['/', '\\', '.']) {
                    continue;
                }
                if fsutil::write_json(&study.join(format!("{id}.json")), a).is_err() {
                    return;
                }
            }
        }
        if let Some(now) = v.get("now").and_then(Value::as_str) {
            let _ = fsutil::write_json(&study.join(GAME), &serde_json::json!({ "now": now }));
        }
        let _ = std::fs::remove_file(&xray);
    }
    let named = dir.join(CHARACTERS);
    if named.is_file() && !study.join(CHARACTERS).is_file() {
        let Ok(Value::Object(map)) = fsutil::read_json::<Value>(&named) else {
            return;
        };
        if !map.values().all(Value::is_object) {
            return;
        }
        let characters: Vec<Value> = map
            .iter()
            .map(|(rig, n)| {
                let mut c = serde_json::json!({
                    "name": n.get("name").and_then(Value::as_str).unwrap_or(rig),
                    "rig": rig,
                });
                if let Some(role) = n.get("role").and_then(Value::as_str) {
                    c["tags"] = serde_json::json!({ "role": role });
                }
                c
            })
            .collect();
        if fsutil::write_json(
            &study.join(CHARACTERS),
            &serde_json::json!({ "characters": characters }),
        )
        .is_ok()
        {
            let _ = std::fs::remove_file(&named);
        }
    }
}
