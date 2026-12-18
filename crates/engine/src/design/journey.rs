//! The game's page in Design (plan `docs/plans/design.md`): the whole game in the order a player
//! lives it, what is built, and what the user should play and look for. The agent writes small
//! files in `.mosim/design/page/` (their format is in `sections/design/page.md`):
//!
//! ```text
//! game.json     name, line, art, stats, stops (their order), ten (the checks to play first)
//! <stop>.json   one per stop: title, when, line, art, play, lead, numbers, blocks, beats,
//!               things (each with the agent's word for its state), checks
//! ```
//!
//! Mosim checks none of it: it draws what parses and names what didn't (`problems`). It joins each
//! `play` with the Scenario of that id (does it exist, its current picture), each `doc` with that
//! doc's title, and each check with the user's mark. The marks are Mosim's own file,
//! `.mosim/design/looked.json`, in the game's folder so they travel with it.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use mosim_index::Index;
use mosim_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

use crate::blocks::{Block, Stat, blocks_of, list_of, read_value, str_of};
use crate::error::Result;
use crate::scenarios::{self, Face};

const GAME: &str = "game.json";

/// Where the agent writes the page (`.mosim/design/page/`).
#[must_use]
pub fn page_dir(project: &Project) -> PathBuf {
    super::dir(project).join("page")
}

fn looked_path(project: &Project) -> PathBuf {
    super::dir(project).join("looked.json")
}

// ---------------------------------------------------------------------------------------------
// What the page shows

/// How far a thing is, in the agent's word. Mosim never works it out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum ThingState {
    Built,
    Building,
    #[default]
    Designed,
}

/// The user's verdict on a check.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum LookMark {
    /// Looks right.
    Ok,
    /// Something's off.
    Off,
}

/// One entry of `looked.json`: what the user said about a check, and when.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Looked {
    pub mark: LookMark,
    /// What was off, in the user's words.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub words: Option<String>,
    /// Unix ms.
    pub at: f64,
}

/// A `play`: the Scenario it names, joined with the game.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PlayRef {
    /// The Scenario's id, as written.
    pub id: String,
    /// The game has a Scenario of this id (no Play button without one).
    pub found: bool,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

/// A `doc`: the doc it names, with its title when the game has it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DocRef {
    pub id: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

/// A picture on the page, from the game folder: the `shot` or `art` written, else the current
/// picture of the Scenario its `play` names.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, rename = "JourneyPicture")]
pub struct Picture {
    pub path: String,
    /// When a Scenario's picture was saved (Unix ms), so a new one replaces the old on screen.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<f64>,
}

/// The top of the page (`game.json`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct JourneyHead {
    pub name: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line: Option<String>,
    /// The game's key art.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub art: Option<String>,
    /// The agent's numbers (hours playable, level reached).
    pub stats: Vec<Stat>,
}

/// One screen of "What happens, in order".
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, rename = "JourneyBeat")]
pub struct Beat {
    pub label: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<Picture>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play: Option<PlayRef>,
}

/// One thing of "What's in it".
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, rename = "JourneyThing")]
pub struct Thing {
    pub label: String,
    pub state: ThingState,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play: Option<PlayRef>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc: Option<DocRef>,
    /// The release that brought it, as written.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release: Option<String>,
    /// It came with the newest release the page names.
    pub new: bool,
}

/// One thing for the user to play and judge.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, rename = "JourneyCheck")]
pub struct Check {
    pub id: String,
    /// `<stop>/<id>`: how its mark is kept and how `ten` names it.
    pub key: String,
    pub ask: String,
    /// What the player should see or feel.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub look: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub minutes: Option<f64>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<Picture>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play: Option<PlayRef>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc: Option<DocRef>,
    /// What the user said about it; none while it waits for them.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mark: Option<Looked>,
}

/// One stop of the journey (`<stop>.json`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, rename = "JourneyStop")]
pub struct Stop {
    pub id: String,
    pub title: String,
    /// When a player gets here ("0 to 3 minutes", "Day 1").
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub line: Option<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<Picture>,
    /// Where "Play from here" starts.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play: Option<PlayRef>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lead: Option<String>,
    pub numbers: Vec<Stat>,
    pub blocks: Vec<Block>,
    pub beats: Vec<Beat>,
    pub things: Vec<Thing>,
    pub checks: Vec<Check>,
    /// How many of its things are built.
    pub built: u32,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct JourneyCounts {
    pub things: u32,
    pub built: u32,
    pub checks: u32,
    /// Checks with no mark yet.
    pub waiting: u32,
}

/// Topic `project/<id>/journey`: everything the page draws.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Journey {
    /// None while the game has no page.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub head: Option<JourneyHead>,
    pub stops: Vec<Stop>,
    /// The checks to play first, by key.
    pub ten: Vec<String>,
    pub counts: JourneyCounts,
    /// The game stops here today: the place in `stops` of the first one with nothing built,
    /// when stops before it have something.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub band: Option<u32>,
    /// Scenarios no stop names, by id.
    pub loose: Vec<String>,
    /// What didn't parse, as "hook.json: block 2 (flow): missing field sinks".
    pub problems: Vec<String>,
}

// ---------------------------------------------------------------------------------------------
// As written

#[derive(Debug, Deserialize)]
struct BeatIn {
    label: String,
    #[serde(default)]
    note: Option<String>,
    #[serde(default)]
    shot: Option<String>,
    #[serde(default)]
    play: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ThingIn {
    label: String,
    #[serde(default)]
    state: ThingState,
    #[serde(default)]
    play: Option<String>,
    #[serde(default)]
    doc: Option<String>,
    #[serde(default)]
    release: Option<String>,
}

#[derive(Debug, Deserialize)]
struct CheckIn {
    id: String,
    ask: String,
    #[serde(default)]
    look: Option<String>,
    #[serde(default)]
    minutes: Option<f64>,
    #[serde(default)]
    shot: Option<String>,
    #[serde(default)]
    play: Option<String>,
    #[serde(default)]
    doc: Option<String>,
}

/// What the page's links are joined with.
struct Game {
    faces: BTreeMap<String, Face>,
    /// Doc titles by id.
    docs: BTreeMap<String, String>,
    marks: BTreeMap<String, Looked>,
    /// The Scenario ids the page names.
    played: BTreeSet<String>,
}

impl Game {
    fn play(&mut self, written: Option<String>) -> Option<PlayRef> {
        let id = written
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty())?;
        let face = self.faces.get(&id);
        self.played.insert(id.clone());
        Some(PlayRef {
            found: face.is_some(),
            name: face.and_then(|f| f.name.clone()),
            id,
        })
    }

    /// The picture written, else the one of the Scenario `play` names.
    fn picture(&self, written: Option<&str>, play: Option<&PlayRef>) -> Option<Picture> {
        if let Some(path) = written.map(clean_path).filter(|p| !p.is_empty()) {
            return Some(Picture { path, at: None });
        }
        let face = self.faces.get(&play?.id)?;
        Some(Picture {
            path: face.picture.clone()?,
            at: face.picture_at,
        })
    }

    /// Scenarios no stop names. One is on the page when a stop names it or one of its chapters.
    fn loose(&self) -> Vec<String> {
        let named: BTreeSet<&str> = self
            .played
            .iter()
            .map(|id| {
                self.faces
                    .get(id)
                    .and_then(|f| f.chapter_of.as_deref())
                    .unwrap_or(id)
            })
            .collect();
        self.faces
            .values()
            .filter(|f| f.chapter_of.is_none() && !named.contains(f.id.as_str()))
            .map(|f| f.id.clone())
            .collect()
    }

    /// A doc by its id (`features/pets`); its path (`docs/features/pets.md`) reads the same.
    fn doc(&self, written: Option<String>) -> Option<DocRef> {
        let written = written?;
        let id = clean_path(&written);
        let id = id.strip_prefix("docs/").unwrap_or(&id);
        let id = id.strip_suffix(".md").unwrap_or(id);
        (!id.is_empty()).then(|| DocRef {
            title: self.docs.get(id).cloned(),
            id: id.to_owned(),
        })
    }
}

fn clean_path(written: &str) -> String {
    written
        .trim()
        .trim_start_matches("./")
        .trim_start_matches('/')
        .to_owned()
}

fn count(n: usize) -> u32 {
    u32::try_from(n).unwrap_or(u32::MAX)
}

/// One stop's file, read and joined.
fn stop_of(id: &str, o: &Map<String, Value>, game: &mut Game, problems: &mut Vec<String>) -> Stop {
    let label = format!("{id}.json");
    let play = game.play(str_of(o, "play"));
    let beats = list_of::<BeatIn>(o, "beats", &label, problems)
        .into_iter()
        .map(|b| {
            let play = game.play(b.play);
            Beat {
                picture: game.picture(b.shot.as_deref(), play.as_ref()),
                label: b.label,
                note: b.note,
                play,
            }
        })
        .collect();
    let things: Vec<Thing> = list_of::<ThingIn>(o, "things", &label, problems)
        .into_iter()
        .map(|t| Thing {
            play: game.play(t.play),
            doc: game.doc(t.doc),
            label: t.label,
            state: t.state,
            release: t.release.filter(|r| !r.trim().is_empty()),
            new: false,
        })
        .collect();
    let checks = list_of::<CheckIn>(o, "checks", &label, problems)
        .into_iter()
        .map(|c| {
            let key = format!("{id}/{}", c.id);
            let play = game.play(c.play);
            Check {
                picture: game.picture(c.shot.as_deref(), play.as_ref()),
                doc: game.doc(c.doc),
                mark: game.marks.get(&key).cloned(),
                id: c.id,
                key,
                ask: c.ask,
                look: c.look,
                minutes: c.minutes,
                play,
            }
        })
        .collect();
    Stop {
        id: id.to_owned(),
        title: str_of(o, "title").unwrap_or_else(|| id.to_owned()),
        when: str_of(o, "when"),
        line: str_of(o, "line"),
        picture: game.picture(str_of(o, "art").as_deref(), play.as_ref()),
        play,
        lead: str_of(o, "lead"),
        numbers: list_of(o, "numbers", &label, problems),
        blocks: blocks_of(o, &label, problems),
        beats,
        built: count(
            things
                .iter()
                .filter(|t| t.state == ThingState::Built)
                .count(),
        ),
        things,
        checks,
    }
}

/// Marks the things of the newest release the page names as new.
fn mark_new(project: &Project, stops: &mut [Stop]) {
    let releases: Vec<String> = crate::releases::load(project)
        .map(|r| r.releases.into_iter().map(|r| r.id).collect())
        .unwrap_or_default();
    let newest = stops
        .iter()
        .flat_map(|s| &s.things)
        .filter_map(|t| releases.iter().position(|r| Some(r) == t.release.as_ref()))
        .max()
        .map(|i| releases[i].clone());
    for thing in stops.iter_mut().flat_map(|s| &mut s.things) {
        thing.new = newest.is_some() && thing.release == newest;
    }
}

/// The user's marks, by check key. A file that doesn't read is no marks.
#[must_use]
pub fn marks(project: &Project) -> BTreeMap<String, Looked> {
    fsutil::read_json(&looked_path(project)).unwrap_or_default()
}

/// Everything the page draws, read now from the game's folder.
pub fn read(project: &Project, index: &Index) -> Result<Journey> {
    let dir = page_dir(project);
    let mut problems = Vec::new();
    let mut game = Game {
        faces: scenarios::faces(project, index)?
            .into_iter()
            .map(|f| (f.id.clone(), f))
            .collect(),
        docs: crate::docs::with_skins(project)?
            .into_iter()
            .map(|d| (d.id, d.title))
            .collect(),
        marks: marks(project),
        played: BTreeSet::new(),
    };
    let written: Vec<String> = std::fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            e.file_name()
                .to_str()?
                .strip_suffix(".json")
                .map(str::to_owned)
        })
        .filter(|id| format!("{id}.json") != GAME)
        .collect();

    let head_file = read_value(&dir.join(GAME), &mut problems, GAME);
    let Some(head_file) = head_file.as_ref().and_then(Value::as_object) else {
        if head_file.is_some() {
            problems.push(format!("{GAME}: not an object"));
        } else if !written.is_empty() && problems.is_empty() {
            problems.push(format!(
                "{GAME}: not written yet, so the page can't be drawn"
            ));
        }
        return Ok(Journey {
            problems,
            ..Journey::default()
        });
    };
    let order: Vec<String> = list_of(head_file, "stops", GAME, &mut problems);
    let mut stops = Vec::new();
    for id in &order {
        let label = format!("{id}.json");
        let Some(file) = read_value(&dir.join(&label), &mut problems, &label) else {
            if !problems.iter().any(|p| p.starts_with(&label)) {
                problems.push(format!("{label}: named in {GAME}'s stops, not written yet"));
            }
            continue;
        };
        match file.as_object() {
            Some(o) => stops.push(stop_of(id, o, &mut game, &mut problems)),
            None => problems.push(format!("{label}: not an object")),
        }
    }
    for id in written.iter().filter(|id| !order.contains(id)) {
        problems.push(format!(
            "{id}.json: not in {GAME}'s stops, so it isn't shown"
        ));
    }

    mark_new(project, &mut stops);

    let keys: BTreeSet<&str> = stops
        .iter()
        .flat_map(|s| &s.checks)
        .map(|c| c.key.as_str())
        .collect();
    let mut ten = Vec::new();
    for key in list_of::<String>(head_file, "ten", GAME, &mut problems) {
        if keys.contains(key.as_str()) {
            ten.push(key);
        } else {
            problems.push(format!("{GAME}: ten names `{key}`, which no stop has"));
        }
    }

    let checks = || stops.iter().flat_map(|s| &s.checks);
    let counts = JourneyCounts {
        things: count(stops.iter().map(|s| s.things.len()).sum()),
        built: stops.iter().map(|s| s.built).sum(),
        checks: count(checks().count()),
        waiting: count(checks().filter(|c| c.mark.is_none()).count()),
    };
    let band = stops
        .iter()
        .position(|s| s.built == 0)
        .filter(|at| *at > 0)
        .map(count);

    Ok(Journey {
        head: Some(JourneyHead {
            name: str_of(head_file, "name").unwrap_or_else(|| project.config.name.clone()),
            line: str_of(head_file, "line"),
            art: str_of(head_file, "art").map(|a| clean_path(&a)),
            stats: list_of(head_file, "stats", GAME, &mut problems),
        }),
        stops,
        ten,
        counts,
        band,
        loose: game.loose(),
        problems,
    })
}

/// The user's verdict on a check (`<stop>/<id>`), kept until they change it; `None` clears it.
pub fn look(
    project: &Project,
    check: &str,
    mark: Option<LookMark>,
    words: Option<&str>,
) -> Result<()> {
    let mut all = marks(project);
    match mark {
        Some(mark) => {
            #[allow(clippy::cast_precision_loss)]
            let at = crate::util::now_ms() as f64;
            all.insert(
                check.to_owned(),
                Looked {
                    mark,
                    words: words
                        .map(str::trim)
                        .filter(|w| !w.is_empty())
                        .map(str::to_owned),
                    at,
                },
            );
        }
        None => {
            all.remove(check);
        }
    }
    Ok(fsutil::write_json(&looked_path(project), &all)?)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn project() -> (tempfile::TempDir, Project) {
        let tmp = tempfile::tempdir().expect("tempdir");
        let project =
            mosim_project::init::init(tmp.path(), mosim_project::init::InitOptions::default())
                .expect("init");
        (tmp, project)
    }

    fn write(project: &Project, rel: &str, text: &str) {
        let path = project.root().join(rel);
        std::fs::create_dir_all(path.parent().expect("parent")).expect("dir");
        std::fs::write(path, text).expect("write");
    }

    fn page(project: &Project, file: &str, value: &Value) {
        write(
            project,
            &format!(".mosim/design/page/{file}"),
            &value.to_string(),
        );
    }

    fn journey(project: &Project) -> Journey {
        let mut index = Index::open(project).expect("index");
        index.refresh().expect("refresh");
        read(project, &index).expect("read")
    }

    #[test]
    fn a_game_with_no_page_has_no_head_and_no_problems() {
        let (_tmp, p) = project();
        let j = journey(&p);
        assert_eq!(j.head, None);
        assert!(j.stops.is_empty() && j.problems.is_empty(), "{j:#?}");
    }

    #[test]
    #[allow(clippy::too_many_lines)]
    fn the_page_is_read_joined_and_counted() {
        let (_tmp, p) = project();
        write(
            &p,
            ".mosim/scenarios/hook/last-night.scenario.ts",
            "export const name = \"The Last Night\";\nexport function run() {}\n",
        );
        write(
            &p,
            ".mosim/scenarios/hotel/cart.scenario.ts",
            "export function run() {}\n",
        );
        write(&p, ".mosim/scenarios/hook/last-night.png", "png");
        write(&p, "docs/features/last-night.md", "# The Last Night\n");
        page(
            &p,
            "game.json",
            &json!({
                "name": "Claws", "line": "A hotel between worlds.",
                "stats": [ { "value": 20, "label": "hours playable" }, "not a stat" ],
                "stops": [ "hook", "mid", "around", "ghost" ],
                "ten": [ "hook/fast", "hook/nope" ]
            }),
        );
        page(
            &p,
            "hook.json",
            &json!({
                "title": "The hook", "when": "0 to 3 minutes", "play": "last-night",
                "numbers": [ { "value": "0:05", "label": "to the first fight" } ],
                "blocks": [
                    { "type": "bars", "bars": [ { "label": "Yours", "value": 5 } ] },
                    { "type": "flow", "sinks": "none" }
                ],
                "beats": [ { "label": "The fight", "play": "last-night" },
                           { "label": "The title", "shot": "./art/title.png", "play": "last-night" } ],
                "things": [
                    { "label": "The planned loss", "state": "built", "play": "last-night",
                      "doc": "docs/features/last-night.md" },
                    { "label": "The register", "state": "building", "play": "gone", "doc": "nope" },
                    { "label": "A typo", "state": "done" }
                ],
                "checks": [
                    { "id": "fast", "ask": "Does it start fast?", "look": "Five seconds.",
                      "minutes": 1, "play": "last-night" },
                    { "id": "story", "ask": "Does losing feel like story?" }
                ]
            }),
        );
        page(
            &p,
            "mid.json",
            &json!({ "things": [ { "label": "The Forge" } ] }),
        );
        page(
            &p,
            "around.json",
            &json!({ "things": [ { "label": "The shop", "state": "built" } ] }),
        );
        page(&p, "spare.json", &json!({ "title": "Spare" }));
        look(&p, "hook/fast", Some(LookMark::Ok), None).expect("look");

        let j = journey(&p);
        let head = j.head.as_ref().expect("head");
        assert_eq!(head.name, "Claws");
        assert_eq!(head.stats.len(), 1);
        assert_eq!(head.stats[0].value, "20");
        let ids: Vec<&str> = j.stops.iter().map(|s| s.id.as_str()).collect();
        assert_eq!(ids, ["hook", "mid", "around"]);

        let hook = &j.stops[0];
        assert_eq!(
            hook.blocks.len(),
            1,
            "the flow that doesn't parse is left out"
        );
        assert_eq!(
            hook.things.len(),
            2,
            "so is the thing with a state of its own"
        );
        assert_eq!(hook.built, 1);
        // A `play` with its Scenario: found, named, and its picture stands in.
        let play = hook.play.as_ref().expect("play");
        assert!(play.found);
        assert_eq!(play.name.as_deref(), Some("The Last Night"));
        let picture = hook.picture.as_ref().expect("picture");
        assert_eq!(picture.path, ".mosim/scenarios/hook/last-night.png");
        assert!(picture.at.is_some());
        // A written picture wins over the Scenario's.
        assert_eq!(
            hook.beats[1].picture,
            Some(Picture {
                path: "art/title.png".into(),
                at: None
            })
        );
        // A `play` without its Scenario, a `doc` without its doc.
        let register = &hook.things[1];
        assert!(!register.play.as_ref().expect("play").found);
        assert_eq!(register.doc.as_ref().expect("doc").title, None);
        let loss = hook.things[0].doc.as_ref().expect("doc");
        assert_eq!(loss.id, "features/last-night");
        assert_eq!(loss.title.as_deref(), Some("The Last Night"));
        // Marks.
        assert_eq!(hook.checks[0].key, "hook/fast");
        assert_eq!(
            hook.checks[0].mark.as_ref().map(|m| m.mark),
            Some(LookMark::Ok)
        );
        assert_eq!(hook.checks[1].mark, None);

        assert_eq!(j.stops[1].things[0].state, ThingState::Designed);
        assert_eq!(j.ten, ["hook/fast"]);
        assert_eq!(
            j.counts,
            JourneyCounts {
                things: 4,
                built: 2,
                checks: 2,
                waiting: 1
            }
        );
        // The game stops before the first stop with nothing built, though a later one has some.
        assert_eq!(j.band, Some(1));
        assert_eq!(j.loose, ["cart"]);
        for said in [
            "game.json: stats 2",
            "hook.json: block 2 (flow)",
            "hook.json: things 3",
            "ghost.json: named in game.json's stops",
            "spare.json: not in game.json's stops",
            "game.json: ten names `hook/nope`",
        ] {
            assert!(
                j.problems.iter().any(|p| p.starts_with(said)),
                "{said}: {:#?}",
                j.problems
            );
        }
        assert_eq!(j.problems.len(), 6, "{:#?}", j.problems);
    }

    #[test]
    fn a_stop_that_is_not_json_is_named_and_the_rest_still_shows() {
        let (_tmp, p) = project();
        page(&p, "game.json", &json!({ "stops": [ "hook", "late" ] }));
        write(&p, ".mosim/design/page/hook.json", "{ title: The hook }");
        page(&p, "late.json", &json!({ "title": "The long game" }));
        let j = journey(&p);
        assert_eq!(j.stops.len(), 1);
        assert_eq!(j.stops[0].title, "The long game");
        assert_eq!(j.band, None, "nothing is built, so the game stops nowhere");
        assert_eq!(j.problems.len(), 1, "{:#?}", j.problems);
        assert!(j.problems[0].starts_with("hook.json: not JSON"));
    }

    #[test]
    fn a_mark_stays_until_the_user_changes_it() {
        let (_tmp, p) = project();
        look(&p, "hook/fast", Some(LookMark::Off), Some("  Too slow  ")).expect("look");
        let all = marks(&p);
        assert_eq!(all["hook/fast"].mark, LookMark::Off);
        assert_eq!(all["hook/fast"].words.as_deref(), Some("Too slow"));
        look(&p, "hook/fast", Some(LookMark::Ok), None).expect("look");
        assert_eq!(marks(&p)["hook/fast"].words, None);
        look(&p, "hook/fast", None, None).expect("look");
        assert!(marks(&p).is_empty());
    }

    #[test]
    fn things_of_the_newest_release_named_are_new() {
        let (_tmp, p) = project();
        for id in ["v0-1", "v0-2"] {
            write(
                &p,
                &format!(".mosim/releases/{id}/release.md"),
                &format!("# {id}\n"),
            );
        }
        page(&p, "game.json", &json!({ "stops": [ "hook" ] }));
        page(
            &p,
            "hook.json",
            &json!({ "things": [
                { "label": "Old", "state": "built", "release": "v0-1" },
                { "label": "New", "state": "built", "release": "v0-2" },
                { "label": "Other", "state": "built", "release": "someday" }
            ] }),
        );
        let new: Vec<bool> = journey(&p).stops[0].things.iter().map(|t| t.new).collect();
        assert_eq!(new, [false, true, false]);
    }
}
