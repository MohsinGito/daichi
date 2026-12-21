//! One studied game, as Study shows it (`docs/plans/study.md`): the study agent saves what it
//! learned in `study/` ([`files`]); tools find everything the game has ([`catalog`]); the user
//! picks what to bring to their game (`picks.json`).

pub mod catalog;
pub mod files;

use std::collections::BTreeMap;

use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::bank::AREAS;
use crate::sources::{self, Source, SourceKind};
use crate::{datalock, feelref};

/// The sources Study shows as games: everything but the user's own words, and not what another
/// source made (a store page's downloaded app and trailer are part of that page's game).
pub fn games(all: &[Source]) -> impl Iterator<Item = &Source> {
    let made: std::collections::HashSet<&str> = all
        .iter()
        .flat_map(|s| s.made.iter().map(String::as_str))
        .collect();
    all.iter()
        .filter(move |s| s.kind != SourceKind::Idea && !made.contains(s.id.as_str()))
}

/// A game and the sources it made, the game first.
#[must_use]
pub fn parts<'a>(all: &'a [Source], game: &'a Source) -> Vec<&'a Source> {
    std::iter::once(game)
        .chain(all.iter().filter(|s| game.made.contains(&s.id)))
        .collect()
}

/// An area's id and name, in order.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AreaName {
    pub id: String,
    pub name: String,
}

/// Topic `project/<id>/study`: every studied game's card.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct StudyState {
    pub games: Vec<catalog::GameCard>,
    /// The nine areas, in order.
    pub areas: Vec<AreaName>,
}

/// The nine areas.
#[must_use]
pub fn area_names() -> Vec<AreaName> {
    AREAS
        .iter()
        .map(|a| AreaName {
            id: a.id.to_owned(),
            name: a.name.to_owned(),
        })
        .collect()
}

/// The game a source is part of (itself when it is one).
#[must_use]
pub fn game_of<'a>(all: &'a [Source], id: &str) -> Option<&'a Source> {
    all.iter()
        .find(|s| s.made.iter().any(|m| m == id))
        .or_else(|| all.iter().find(|s| s.id == id))
}

/// What the user wants from one area of a game.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum Pick {
    Skip,
    Idea,
    Copy,
}

/// One row of "Bring to my game".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PickRow {
    pub area: String,
    #[ts(optional)]
    pub pick: Option<Pick>,
    /// Files tools generate for it on Copy (content-relative), from the study's mapping.
    pub files: Vec<String>,
    /// The user's changes to copied numbers, as they read.
    pub tweaks: Vec<String>,
    /// Feel moments copied with their measured timing.
    pub moments: u32,
}

fn picks_path(project: &Project, id: &str) -> std::path::PathBuf {
    sources::reference_dir(project).join(id).join("picks.json")
}

/// What the user picked per area of a game.
#[must_use]
pub fn picks(project: &Project, id: &str) -> BTreeMap<String, Pick> {
    fsutil::read_json(&picks_path(project, id)).unwrap_or_default()
}

/// Sets (or, `None`, clears) the user's pick for one area of a game.
///
/// # Errors
/// An unknown area or game, or the file can't be written.
pub fn set_pick(project: &Project, id: &str, area: &str, pick: Option<Pick>) -> Result<(), String> {
    if !AREAS.iter().any(|a| a.id == area) {
        return Err(format!("no area `{area}`"));
    }
    sources::load(project, id).map_err(|e| e.to_string())?;
    let mut all = picks(project, id);
    match pick {
        Some(p) => {
            all.insert(area.to_owned(), p);
        }
        None => {
            all.remove(area);
        }
    }
    fsutil::write_json(&picks_path(project, id), &all).map_err(|e| e.to_string())
}

/// "Bring to my game": each area, what the user picked, and what Copy would bring.
#[must_use]
pub fn pick_rows(project: &Project, id: &str) -> Vec<PickRow> {
    let dir = sources::reference_dir(project).join(id);
    picks_of(project, id, feelref::map_of(&dir).as_ref())
}

fn picks_of(project: &Project, id: &str, map: Option<&feelref::FeelMap>) -> Vec<PickRow> {
    let chosen = picks(project, id);
    let maps: Vec<datalock::Mapping> = datalock::mappings(project)
        .into_iter()
        .filter(|(s, _, _)| s == id)
        .flat_map(|(_, _, m)| m)
        .collect();
    let feel_moments = map.map_or(0, |m| {
        u32::try_from(m.moments.iter().filter(|x| x.ours.is_some()).count()).unwrap_or(0)
    });
    AREAS
        .iter()
        .map(|a| {
            let outputs = maps
                .iter()
                .filter(|m| m.area == a.id)
                .flat_map(|m| m.outputs.iter());
            let (mut files, mut tweaks) = (Vec::new(), Vec::new());
            for o in outputs {
                files.push(o.file.clone());
                tweaks.extend(o.transforms.iter().map(datalock::Transform::describe));
            }
            PickRow {
                area: a.id.to_owned(),
                pick: chosen.get(a.id).copied(),
                files,
                tweaks,
                moments: if a.id == "feel" { feel_moments } else { 0 },
            }
        })
        .collect()
}

/// What "Bring them in" did.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct BringResult {
    /// Files written (content-relative).
    pub written: Vec<String>,
    pub problems: Vec<String>,
    /// Copy areas with nothing mapped yet: Design brings them in.
    pub waiting: Vec<String>,
    /// Areas going to Design as ideas.
    pub ideas: Vec<String>,
}

/// Brings in what the user picked from a game: tools copy the mapped numbers and measured
/// feel of Copy areas exactly; Idea areas go to Design (its task names them).
#[must_use]
pub fn bring(project: &Project, id: &str) -> BringResult {
    let dir = sources::reference_dir(project).join(id);
    let rows = picks_of(project, id, feelref::map_of(&dir).as_ref());
    let mut out = BringResult::default();
    for row in &rows {
        match row.pick {
            Some(Pick::Copy) => {
                let mut any = false;
                if !row.files.is_empty() {
                    let (w, p) = datalock::apply(project, Some(&row.area));
                    out.written.extend(w);
                    out.problems.extend(p);
                    any = true;
                }
                if row.area == "feel" && row.moments > 0 {
                    let (w, p) = feelref::apply(project, true);
                    out.written.extend(w);
                    out.problems.extend(p);
                    any = true;
                }
                if !any {
                    out.waiting.push(row.area.clone());
                }
            }
            Some(Pick::Idea) => out.ideas.push(row.area.clone()),
            Some(Pick::Skip) | None => {}
        }
    }
    out.written.sort();
    out.written.dedup();
    out
}

/// The user's picks from every game, as lines for Design's task (empty when none).
#[must_use]
pub fn picks_text(project: &Project) -> String {
    use std::fmt::Write as _;
    let mut out = String::new();
    for s in games(&sources::list(project)) {
        let chosen = picks(project, &s.id);
        if chosen.is_empty() {
            continue;
        }
        let of = |want: Pick| {
            chosen
                .iter()
                .filter(|(_, p)| **p == want)
                .map(|(a, _)| a.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        };
        let _ = write!(out, "- {} (`.daichi/reference/{}/`):", s.name, s.id);
        for (label, want) in [
            ("copy exactly", Pick::Copy),
            ("ideas only", Pick::Idea),
            ("leave out", Pick::Skip),
        ] {
            let list = of(want);
            if !list.is_empty() {
                let _ = write!(out, " {label}: {list};");
            }
        }
        out.push('\n');
    }
    out
}
