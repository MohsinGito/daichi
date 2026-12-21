//! Everything a studied game has, found in one walk of its parts' folders: the card Study's home
//! shows, its page, and every character, screen, picture, clip, sound, doc, table and measured
//! timing, to search and filter. The daemon keeps one per game and builds it again when the
//! game's folders change; nothing here is saved.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::Path;

use daichi_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::PickRow;
use super::files::{self, AreaLight, AreaPage, Block, GameHead, Stat};
use crate::sources::{self, LinkKind, Source, SourceKind};
use crate::{feelref, systems, tables, teardown};

/// Words of a doc searched, from its start.
const DOC_TEXT: usize = 64 * 1024;
/// Characters the page shows before "See all".
const PAGE_CAST: usize = 8;
/// Pictures at the top of the page when the study picked none.
const REEL: usize = 12;

/// What a thing in a game is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum ItemKind {
    Character,
    Screen,
    Art,
    Clip,
    Sound,
    Doc,
    Table,
    Timing,
}

impl ItemKind {
    pub const ALL: [Self; 8] = [
        Self::Character,
        Self::Screen,
        Self::Art,
        Self::Clip,
        Self::Sound,
        Self::Doc,
        Self::Table,
        Self::Timing,
    ];

    #[must_use]
    pub fn parse(s: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|k| k.as_str() == s.trim().to_ascii_lowercase())
    }

    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Character => "character",
            Self::Screen => "screen",
            Self::Art => "art",
            Self::Clip => "clip",
            Self::Sound => "sound",
            Self::Doc => "doc",
            Self::Table => "table",
            Self::Timing => "timing",
        }
    }
}

/// One thing in a game.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct StudyItem {
    /// Unique in the game: a file's project-relative path, `character:<n>`, `table:<part>/<name>`.
    pub id: String,
    pub kind: ItemKind,
    /// The part of the game it is in (a source id).
    pub part: String,
    /// Its file, project-relative.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub title: String,
    /// What it shows under: a folder, a character's line, a table's system (empty: none).
    pub group: String,
    /// One line under its title.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sub: Option<String>,
    /// What it can be filtered by.
    pub tags: BTreeMap<String, String>,
    /// A picture of it, project-relative.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<String>,
    /// A character's decoded skeleton folder (`anim/spine/export/<rig>` of `part`).
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rig: Option<String>,
    #[ts(optional, type = "number")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bytes: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct KindCount {
    pub kind: ItemKind,
    pub count: u32,
}

/// A source that is part of a game (the store page, the app fetched from it, its trailer).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PartInfo {
    pub id: String,
    pub name: String,
    pub kind: SourceKind,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub link: Option<LinkKind>,
}

/// A game on Study's home.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct GameCard {
    pub id: String,
    pub name: String,
    pub parts: Vec<PartInfo>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cover: Option<String>,
    /// A few of its screens, project-relative.
    pub shots: Vec<String>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pitch: Option<String>,
    pub stats: Vec<Stat>,
    /// The nine areas, in order.
    pub lights: Vec<AreaLight>,
    pub counts: Vec<KindCount>,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub now: Option<String>,
    /// When it was found (ms): its page and lists changed when this does.
    #[ts(type = "number")]
    pub stamp: u64,
}

/// The characters' section of a game's page.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CastPage {
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    pub blocks: Vec<Block>,
    /// The first few, in the study's order.
    pub first: Vec<StudyItem>,
}

/// A game's page.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct GamePage {
    pub id: String,
    pub name: String,
    pub origin: String,
    pub parts: Vec<PartInfo>,
    pub head: GameHead,
    /// The nine areas in order, then the sections the study added.
    pub areas: Vec<AreaPage>,
    pub cast: CastPage,
    /// The pictures at its top, project-relative.
    pub reel: Vec<String>,
    /// Colours tools measured from its pictures.
    pub palette: Vec<String>,
    pub counts: Vec<KindCount>,
    /// What the study wrote that didn't parse.
    pub problems: Vec<String>,
    /// Skip / Idea / Copy per area (filled when asked for).
    pub picks: Vec<PickRow>,
    /// The game played and filmed (`daichi ref play`), from any part's `play/state.json`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub play: Option<crate::play::PlayState>,
    #[ts(type = "number")]
    pub stamp: u64,
}

/// A page of a game's things: one kind, words, filters.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export, optional_fields)]
pub struct ItemQuery {
    #[serde(default)]
    pub kind: Option<ItemKind>,
    /// Words, all found in its name, folder, tags or text.
    #[serde(default)]
    pub q: Option<String>,
    /// Tag → the values to keep (any of them).
    #[serde(default)]
    pub filters: Option<BTreeMap<String, Vec<String>>>,
    #[serde(default)]
    pub offset: Option<u32>,
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct FacetValue {
    pub value: String,
    pub count: u32,
}

/// A tag to filter by and its values.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Facet {
    pub key: String,
    pub values: Vec<FacetValue>,
}

/// A page of things.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ItemPage {
    /// How many match (every page).
    pub total: u32,
    /// How many of each kind match the words.
    pub kinds: Vec<KindCount>,
    pub facets: Vec<Facet>,
    pub items: Vec<StudyItem>,
}

/// Everything about one game.
#[derive(Debug, Clone)]
pub struct Catalog {
    pub card: GameCard,
    pub page: GamePage,
    /// The sources it was read from (the game first).
    pub parts: Vec<String>,
    items: Vec<StudyItem>,
    /// Lower-case words searched, one per item.
    words: Vec<String>,
    /// Character tags to filter by, in the study's order.
    facets: Vec<String>,
}

impl Catalog {
    /// Finds everything a game has. `all`: every source (to find its parts).
    #[must_use]
    pub fn build(project: &Project, all: &[Source], game: &Source) -> Self {
        let parts = super::parts(all, game);
        let saved = files::read(project, &parts);
        let mut found = Found::default();
        let multi = parts.len() > 1;
        for p in &parts {
            found.walk(project, p, multi);
            found.tables(project, p);
            found.timings(project, p);
        }
        found.characters(project, &parts, &saved.roster);
        let Found { mut items, palette } = found;
        // Kinds in order, each in the order found (characters as the study listed them).
        items.sort_by_key(|(i, _)| i.kind);
        let (items, words): (Vec<StudyItem>, Vec<String>) = items.into_iter().unzip();

        let counts = counts(items.iter());
        let screens: Vec<String> = items
            .iter()
            .filter(|i| i.kind == ItemKind::Screen)
            .filter_map(|i| i.picture.clone())
            .collect();
        let reel = if saved.head.reel.is_empty() {
            screens.iter().take(REEL).cloned().collect()
        } else {
            saved.head.reel.clone()
        };
        let cover = reel
            .first()
            .cloned()
            .or_else(|| {
                parts
                    .iter()
                    .filter(|p| p.kind == SourceKind::Image)
                    .find_map(|p| p.files.first().cloned())
            })
            .or_else(|| {
                items
                    .iter()
                    .find(|i| i.kind == ItemKind::Art)
                    .and_then(|i| i.picture.clone())
            });
        let part_infos: Vec<PartInfo> = parts
            .iter()
            .map(|p| PartInfo {
                id: p.id.clone(),
                name: p.name.clone(),
                kind: p.kind,
                link: p.link,
            })
            .collect();
        let stamp = daichi_engine::util::now_ms();
        let card = GameCard {
            id: game.id.clone(),
            name: game.name.clone(),
            parts: part_infos.clone(),
            cover,
            shots: reel.iter().take(3).cloned().collect(),
            pitch: saved.head.pitch.clone(),
            stats: saved.head.stats.iter().take(4).cloned().collect(),
            lights: saved
                .areas
                .iter()
                .take(crate::bank::AREAS.len())
                .map(|a| a.light)
                .collect(),
            counts: counts.clone(),
            now: saved.head.now.clone().filter(|n| !n.trim().is_empty()),
            stamp,
        };
        let page = GamePage {
            id: game.id.clone(),
            name: game.name.clone(),
            origin: game.origin.clone(),
            parts: part_infos,
            head: saved.head,
            areas: saved.areas,
            cast: CastPage {
                summary: saved.roster.summary.clone(),
                blocks: saved.roster.blocks.clone(),
                first: items
                    .iter()
                    .filter(|i| i.kind == ItemKind::Character)
                    .take(PAGE_CAST)
                    .cloned()
                    .collect(),
            },
            reel,
            palette,
            counts,
            problems: saved.problems,
            picks: Vec::new(),
            play: play_of(project, &parts),
            stamp,
        };
        Self {
            card,
            page,
            parts: parts.iter().map(|p| p.id.clone()).collect(),
            items,
            words,
            facets: saved.roster.facets,
        }
    }

    /// One page of the things that match.
    #[must_use]
    pub fn query(&self, q: &ItemQuery) -> ItemPage {
        let words: Vec<String> =
            q.q.as_deref()
                .unwrap_or_default()
                .split_whitespace()
                .map(str::to_lowercase)
                .collect();
        let matched: Vec<usize> = (0..self.items.len())
            .filter(|&i| words.iter().all(|w| self.words[i].contains(w.as_str())))
            .collect();
        let kinds = counts(matched.iter().map(|&i| &self.items[i]));
        let of_kind: Vec<usize> = matched
            .into_iter()
            .filter(|&i| q.kind.is_none_or(|k| self.items[i].kind == k))
            .collect();
        let facets = self.facets_of(&of_kind);
        let filters = q.filters.clone().unwrap_or_default();
        let kept: Vec<usize> = of_kind
            .into_iter()
            .filter(|&i| {
                filters.iter().all(|(key, values)| {
                    values.is_empty()
                        || self.items[i]
                            .tags
                            .get(key)
                            .is_some_and(|v| values.contains(v))
                })
            })
            .collect();
        let offset = q.offset.unwrap_or(0) as usize;
        let limit = q.limit.unwrap_or(200).clamp(1, 1000) as usize;
        ItemPage {
            total: u32::try_from(kept.len()).unwrap_or(u32::MAX),
            kinds,
            facets,
            items: kept
                .iter()
                .skip(offset)
                .take(limit)
                .map(|&i| self.items[i].clone())
                .collect(),
        }
    }

    /// The tags these items can be filtered by: the study's first, each value with how many.
    fn facets_of(&self, ids: &[usize]) -> Vec<Facet> {
        let mut values: BTreeMap<&str, BTreeMap<&str, u32>> = BTreeMap::new();
        for &i in ids {
            for (k, v) in &self.items[i].tags {
                *values.entry(k).or_default().entry(v).or_default() += 1;
            }
        }
        let mut keys: Vec<&str> = self
            .facets
            .iter()
            .map(String::as_str)
            .filter(|k| values.contains_key(k))
            .collect();
        keys.extend(
            values
                .keys()
                .filter(|k| !self.facets.iter().any(|f| f == *k)),
        );
        keys.into_iter()
            .filter_map(|key| {
                let vals = values.get(key)?;
                if vals.len() < 2 {
                    return None;
                }
                let mut list: Vec<FacetValue> = vals
                    .iter()
                    .map(|(v, n)| FacetValue {
                        value: (*v).to_owned(),
                        count: *n,
                    })
                    .collect();
                list.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.value.cmp(&b.value)));
                Some(Facet {
                    key: key.to_owned(),
                    values: list,
                })
            })
            .collect()
    }

    /// Every item (the CLI's search and tests).
    #[must_use]
    pub fn items(&self) -> &[StudyItem] {
        &self.items
    }
}

fn counts<'a>(items: impl Iterator<Item = &'a StudyItem>) -> Vec<KindCount> {
    let mut n: BTreeMap<ItemKind, u32> = BTreeMap::new();
    for i in items {
        *n.entry(i.kind).or_default() += 1;
    }
    n.into_iter()
        .map(|(kind, count)| KindCount { kind, count })
        .collect()
}

/// The game's play, from whichever of its parts it was filmed into.
fn play_of(project: &Project, parts: &[&Source]) -> Option<crate::play::PlayState> {
    parts
        .iter()
        .find_map(|p| crate::play::read(&sources::reference_dir(project).join(&p.id)))
}

/// Folders of a part that hold no things to show: what was brought in as it came, indexes,
/// raw video frames, step stamps, the study's own files (they are the page), and a play's
/// working files (its pieces are clips).
fn skipped(rel: &str) -> bool {
    matches!(
        rel,
        "in" | "index" | "media/frames" | "raw/.steps" | "study" | "play"
    )
}

#[derive(Default)]
struct Found {
    /// Each thing and its lower-case words to search.
    items: Vec<(StudyItem, String)>,
    palette: Vec<String>,
}

impl Found {
    fn push(&mut self, item: StudyItem, text: &str) {
        let mut w = format!(
            "{} {} {}",
            item.title,
            item.group,
            item.path.as_deref().unwrap_or("")
        );
        for v in item.tags.values() {
            w.push(' ');
            w.push_str(v);
        }
        if let Some(sub) = &item.sub {
            w.push(' ');
            w.push_str(sub);
        }
        w.push(' ');
        w.push_str(text);
        self.items.push((item, w.to_lowercase()));
    }

    /// The files of one part.
    fn walk(&mut self, project: &Project, part: &Source, multi: bool) {
        let dir = sources::reference_dir(project).join(&part.id);
        let media = teardown::media_index(project, &part.id);
        if self.palette.is_empty() {
            self.palette.clone_from(&media.palette);
        }
        let store: BTreeSet<&str> = media.shots.iter().map(String::as_str).collect();
        let files = files_in(&dir);
        for (path, bytes) in files {
            let inner = daichi_project::fsutil::relative_slash(&dir, &path).unwrap_or_default();
            let rel = sources::rel(project, &path);
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(str::to_ascii_lowercase)
                .unwrap_or_default();
            let folder = inner.rsplit_once('/').map_or("", |(f, _)| f).to_owned();
            let kind = match ext.as_str() {
                "png" | "jpg" | "jpeg" | "webp" | "gif" | "img" => {
                    if store.contains(rel.as_str())
                        || folder == "shots"
                        || folder.starts_with("shots/")
                    {
                        ItemKind::Screen
                    } else if ext == "img" {
                        continue;
                    } else {
                        ItemKind::Art
                    }
                }
                "html" if folder == "mockups" => ItemKind::Screen,
                "mp4" | "webm" | "mov" | "m4v" => ItemKind::Clip,
                "ogg" | "mp3" | "wav" | "m4a" | "aac" | "flac" | "opus" => ItemKind::Sound,
                "md" | "txt" | "csv" => ItemKind::Doc,
                _ => continue,
            };
            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or_default()
                .to_owned();
            let mut tags = BTreeMap::new();
            if multi {
                tags.insert("from".to_owned(), part.name.clone());
            }
            if !folder.is_empty() {
                tags.insert("folder".to_owned(), folder.clone());
            }
            let (title, sub, text) = if kind == ItemKind::Doc {
                let text = read_start(&path);
                let title = text
                    .lines()
                    .find_map(|l| l.strip_prefix("# "))
                    .map_or_else(|| words_of(&stem), |t| t.trim().to_owned());
                let n = text.split_whitespace().count();
                (title, Some(format!("{n} words")), text)
            } else {
                (words_of(&stem), None, String::new())
            };
            let picture = matches!(kind, ItemKind::Screen | ItemKind::Art).then(|| rel.clone());
            self.push(
                StudyItem {
                    id: rel.clone(),
                    kind,
                    part: part.id.clone(),
                    path: Some(rel),
                    title,
                    group: folder,
                    sub,
                    tags,
                    picture,
                    rig: None,
                    bytes,
                },
                &text,
            );
        }
    }

    /// A part's decoded tables, grouped by the system they belong to.
    fn tables(&mut self, project: &Project, part: &Source) {
        let dir = sources::reference_dir(project).join(&part.id);
        if !tables::db_path(&dir).is_file() {
            return;
        }
        let Ok(conn) = tables::open(&dir) else {
            return;
        };
        let infos = tables::tables(&conn);
        let mut system_of: HashMap<String, String> = HashMap::new();
        for r in systems::routes(&dir, &infos).systems {
            let name = if r.name.is_empty() { r.id } else { r.name };
            for t in r.tables {
                system_of.entry(t).or_insert_with(|| name.clone());
            }
        }
        for t in infos {
            let mut tags = BTreeMap::new();
            tags.insert("kind".to_owned(), t.kind.clone());
            let columns = t.columns.join(" ");
            self.push(
                StudyItem {
                    id: format!("table:{}/{}", part.id, t.name),
                    kind: ItemKind::Table,
                    part: part.id.clone(),
                    path: None,
                    group: system_of.get(&t.name).cloned().unwrap_or_default(),
                    sub: Some(format!("{} rows · {} columns", t.rows, t.columns.len())),
                    title: t.name,
                    tags,
                    picture: None,
                    rig: None,
                    bytes: None,
                },
                &columns,
            );
        }
    }

    /// What tools timed: decoded clips and a video's changes.
    fn timings(&mut self, project: &Project, part: &Source) {
        let dir = sources::reference_dir(project).join(&part.id);
        for (name, m) in feelref::measured(&dir, &part.id) {
            let sub = match &m.curve {
                Some(c) => format!("{} ms · {c}", m.duration.round()),
                None => format!("{} ms", m.duration.round()),
            };
            let mut tags = BTreeMap::new();
            if let Some(c) = &m.curve {
                tags.insert("curve".to_owned(), c.clone());
            }
            let video = name.starts_with("video:");
            tags.insert(
                "from".to_owned(),
                if video { "video" } else { "game files" }.to_owned(),
            );
            self.push(
                StudyItem {
                    id: format!("timing:{}/{name}", part.id),
                    kind: ItemKind::Timing,
                    part: part.id.clone(),
                    path: None,
                    title: name,
                    group: String::new(),
                    sub: Some(sub),
                    tags,
                    picture: None,
                    rig: None,
                    bytes: None,
                },
                &m.cite,
            );
        }
    }

    /// The study's roster, joined with the skeletons tools decoded (by `rig`); a skeleton no
    /// character names is one of its own.
    fn characters(&mut self, project: &Project, parts: &[&Source], roster: &files::Roster) {
        let rigs: Vec<daichi_engine::anim::ReferenceRig> = daichi_engine::anim::references(project)
            .into_iter()
            .filter(|r| parts.iter().any(|p| p.id == r.source))
            .collect();
        let mut used = BTreeSet::new();
        let mut seen: HashMap<String, u32> = HashMap::new();
        let mut group_order: Vec<String> = Vec::new();
        let mut list: Vec<(usize, StudyItem, String)> = Vec::new();
        for c in &roster.characters {
            let rig = c
                .rig
                .as_deref()
                .and_then(|r| rigs.iter().find(|x| x.name == r));
            if let Some(r) = rig {
                used.insert((r.source.clone(), r.name.clone()));
            }
            let n = seen.entry(c.name.clone()).or_default();
            *n += 1;
            let id = if *n == 1 {
                format!("character:{}", c.name)
            } else {
                format!("character:{}#{n}", c.name)
            };
            let group = c.group.clone().unwrap_or_default();
            if !group_order.contains(&group) {
                group_order.push(group.clone());
            }
            let text = [c.text.as_deref(), c.how.as_deref()]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(" ");
            list.push((
                group_order.iter().position(|g| *g == group).unwrap_or(0),
                StudyItem {
                    id,
                    kind: ItemKind::Character,
                    part: rig.map_or_else(|| parts[0].id.clone(), |r| r.source.clone()),
                    path: rig.map(|r| r.json.clone()),
                    title: c.name.clone(),
                    group,
                    sub: c.text.clone(),
                    tags: c.tags.clone(),
                    picture: c
                        .picture
                        .clone()
                        .filter(|p| project.root().join(p).is_file()),
                    rig: rig.map(|r| r.name.clone()),
                    bytes: None,
                },
                text,
            ));
        }
        // Characters of a line together, lines in the order the study first named them.
        list.sort_by_key(|(g, _, _)| *g);
        for (_, item, text) in list {
            self.push(item, &text);
        }
        for r in rigs {
            if used.contains(&(r.source.clone(), r.name.clone())) {
                continue;
            }
            self.push(
                StudyItem {
                    id: format!("rig:{}/{}", r.source, r.name),
                    kind: ItemKind::Character,
                    part: r.source.clone(),
                    path: Some(r.json.clone()),
                    title: words_of(&r.name),
                    group: String::new(),
                    sub: None,
                    tags: BTreeMap::new(),
                    picture: None,
                    rig: Some(r.name),
                    bytes: Some(r.bytes),
                },
                "",
            );
        }
    }
}

/// Every file of a part's folder to show, sorted, with its size; hidden files and the folders
/// [`skipped`] are left out.
fn files_in(dir: &Path) -> Vec<(std::path::PathBuf, Option<u64>)> {
    let mut stack = vec![dir.to_path_buf()];
    let mut files = Vec::new();
    while let Some(d) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else {
            continue;
        };
        for e in entries.flatten() {
            if e.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let Ok(ft) = e.file_type() else { continue };
            let path = e.path();
            if ft.is_dir() {
                let inner = daichi_project::fsutil::relative_slash(dir, &path).unwrap_or_default();
                if !skipped(&inner) {
                    stack.push(path);
                }
            } else if ft.is_file() {
                files.push((path, e.metadata().ok().map(|m| m.len())));
            }
        }
    }
    // By folder, then name: a folder's files stay together under one heading.
    files.sort_by(|(a, _), (b, _)| {
        a.parent()
            .cmp(&b.parent())
            .then_with(|| a.file_name().cmp(&b.file_name()))
    });
    files
}

/// The start of a text file, for its title and words.
fn read_start(path: &Path) -> String {
    use std::io::Read as _;
    let mut buf = Vec::new();
    if let Ok(f) = std::fs::File::open(path) {
        let _ = f.take(DOC_TEXT as u64).read_to_end(&mut buf);
    }
    String::from_utf8_lossy(&buf).into_owned()
}

/// `01-intro_camp-zombies` → `01 intro camp zombies`.
fn words_of(stem: &str) -> String {
    stem.replace(['-', '_'], " ").trim().to_owned()
}
