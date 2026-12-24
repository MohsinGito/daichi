//! The game's content files by id, wherever it keeps them in its source (`<id>.screen.json`,
//! `<id>.actor.json`, `<id>.feel.json`, `economy/sources.json`…). Paths are from the game's root;
//! [`content::name_of`] gives the name edits and the live link use.

use std::collections::BTreeMap;

use daichi_project::content::{self, ContentKind};
use daichi_project::{Project, fsutil, recognise};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

use crate::loader;

/// Every content file of the game, sorted by path.
#[must_use]
pub fn files(project: &Project) -> Vec<String> {
    let mut out = daichi_index::content_files(project);
    out.sort();
    out
}

/// Every content file of `kind` as `id → path`. Of two with the same id the first by path counts.
#[must_use]
pub fn list(project: &Project, kind: ContentKind) -> BTreeMap<String, String> {
    list_in(&files(project), kind)
}

/// [`list`] over the [`files`] of a game, for callers that ask for several kinds.
#[must_use]
pub fn list_in(files: &[String], kind: ContentKind) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    for rel in files {
        if let Some(id) = content::classify(rel)
            .filter(|f| f.kind == kind)
            .and_then(|f| f.id)
        {
            out.entry(id).or_insert_with(|| rel.clone());
        }
    }
    out
}

/// The file for one id, or `None` when the game has none.
#[must_use]
pub fn find(project: &Project, kind: ContentKind, id: &str) -> Option<String> {
    list(project, kind).remove(id)
}

/// The game's `theme.json` (colours, fonts, text styles, slices), when it has one.
#[must_use]
pub fn theme(project: &Project) -> Option<String> {
    theme_in(&files(project))
}

fn theme_in(files: &[String]) -> Option<String> {
    files
        .iter()
        .find(|rel| content::classify(rel).is_some_and(|f| f.kind == ContentKind::Tokens))
        .cloned()
}

/// Where a content file is, or goes when the game has none yet (`economy/sources.json`,
/// `feel/<id>.feel.json`, `catalog/monetization.json`, `split-tests.json`…): the one it has, else
/// beside its other files of the kind, else in the folder of that name it already has content in,
/// else in its source folder.
#[must_use]
pub fn place(project: &Project, kind: ContentKind, id: &str) -> String {
    let files = files(project);
    let of_kind: Vec<(&String, Option<String>)> = files
        .iter()
        .filter_map(|rel| Some((rel, content::classify(rel).filter(|f| f.kind == kind)?.id)))
        .collect();
    let same = |found: &&(&String, Option<String>)| found.1.as_deref().unwrap_or("") == id;
    if let Some((found, _)) = of_kind.iter().find(same) {
        return (*found).clone();
    }
    let file = match kind {
        ContentKind::Economy => format!("economy/{id}.json"),
        ContentKind::Curve => format!("economy/curves/{id}.csv"),
        ContentKind::Catalog => "catalog/monetization.json".to_owned(),
        ContentKind::AudioEvents => "audio/events.json".to_owned(),
        ContentKind::AudioBuses => "audio/buses.json".to_owned(),
        ContentKind::Feel => format!("feel/{id}.feel.json"),
        ContentKind::FeelProfile => "feel/profile.json".to_owned(),
        ContentKind::SplitTests => "split-tests.json".to_owned(),
        ContentKind::Sheet => format!("characters/{id}.sheet.json"),
        ContentKind::Config => match &project.engine().tuning {
            Some(folder) if of_kind.is_empty() => {
                let page = project.config.page_folder();
                return format!("{page}{folder}/{id}.tuning.json");
            }
            _ => format!("tuning/{id}.tuning.json"),
        },
        _ => "theme.json".to_owned(),
    };
    if let Some((sibling, _)) = of_kind.first() {
        let name = file.rsplit('/').next().unwrap_or_default();
        let at = sibling.rfind('/').map_or(0, |i| i + 1);
        return format!("{}{name}", &sibling[..at]);
    }
    let folder = file.split_once('/').map(|(folder, _)| format!("{folder}/"));
    let beside = folder.and_then(|folder| {
        files.iter().find_map(|rel| {
            let at = rel
                .match_indices(&folder)
                .map(|(at, _)| at)
                .find(|&at| at == 0 || rel[..at].ends_with('/'))?;
            Some(rel[..at].to_owned())
        })
    });
    let above = beside.unwrap_or_else(|| source_folder(project));
    format!("{above}{file}")
}

/// Where the game's source is, from the project's root with a trailing `/`: beside its content
/// loader, else where its engine wants files (`source`), else `src/` in its page's folder when there
/// is one.
#[must_use]
pub fn source_folder(project: &Project) -> String {
    if let Some(folder) = loader::find(project)
        .and_then(|dir| project.relative(dir.parent()?))
        .filter(|folder| !folder.is_empty())
    {
        return format!("{folder}/");
    }
    let engine = project.engine();
    if let Some(source) = &engine.source {
        return format!("{}{source}/", recognise::folder(project.root(), engine));
    }
    let src = project.page_dir().join("src").is_dir();
    let page = project.config.page_folder();
    format!("{page}{}", if src { "src/" } else { "" })
}

/// The folder the game is served from (`public/`, or `client/public/` when its page is in
/// `client/`), with a trailing `/`: content files name pictures, sounds and models from here.
#[must_use]
pub fn served(project: &Project) -> String {
    format!("{}public/", project.config.page_folder())
}

/// Where the files a tab edits are, or go when the game has none yet, by the name edits use.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ContentPlaces {
    /// `monetization.json`: products, placements, offers.
    pub catalog: String,
    /// `profile.json`: how strong every moment is.
    pub feel_profile: String,
    /// `split-tests.json`: presets compared on real players.
    pub split_tests: String,
}

#[must_use]
pub fn places(project: &Project) -> ContentPlaces {
    let at = |kind| content::name_of(&place(project, kind, ""));
    ContentPlaces {
        catalog: at(ContentKind::Catalog),
        feel_profile: at(ContentKind::FeelProfile),
        split_tests: at(ContentKind::SplitTests),
    }
}

/// Reads a project-relative JSON file (`Null` when missing or broken).
#[must_use]
pub fn read(project: &Project, path: &str) -> Value {
    fsutil::read_json::<Value>(&project.root().join(path)).unwrap_or(Value::Null)
}

/// The slices by name, from every kit file that has them ([`kit`]).
#[must_use]
pub fn slices(project: &Project) -> Map<String, Value> {
    kit(project)
        .tokens
        .get("slices")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default()
}

/// A screen's sample states: `states` in its file.
#[must_use]
pub fn screen_states(project: &Project, screen: &str) -> Option<Map<String, Value>> {
    read(project, screen)
        .get("states")
        .and_then(Value::as_object)
        .cloned()
}

/// The kit split by kind (`kit/colors.json`, `kit/texts.json`, `kit/fonts.json`, `kit/sizes.json`,
/// `kit/slices/<folder>/<id>.slice.json`), merged over the one-file theme like the runtime does.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Kit {
    /// Colours (`color`), fonts (`font`, families), text styles (`text`), sizes and `slices`.
    pub tokens: Value,
    /// The kit folder (project-relative), when the game has split kit files.
    pub folder: Option<String>,
    /// Token group (`color`, `text`, `font`, `sizes`) → the split file holding it.
    pub parts: BTreeMap<String, String>,
    /// Slice id → its own file and the folder it is arranged in (`""` at the top).
    pub slice_files: BTreeMap<String, (String, String)>,
    /// Font name → its font file (project-relative), from `fonts.json` `{ family, file }`.
    pub font_files: BTreeMap<String, String>,
}

/// Token group of a split kit file kind.
fn part_of(kind: ContentKind) -> Option<&'static str> {
    Some(match kind {
        ContentKind::KitColors => "color",
        ContentKind::KitTexts => "text",
        ContentKind::KitFonts => "font",
        ContentKind::KitSizes => "sizes",
        _ => return None,
    })
}

/// The kit's split files: the `kit/` folder in the game's source.
fn kit_files(files: &[String]) -> Vec<(&String, ContentKind, Option<String>)> {
    files
        .iter()
        .filter_map(|rel| {
            let f = content::classify(rel)?;
            (part_of(f.kind).is_some() || f.kind == ContentKind::Slice)
                .then_some((rel, f.kind, f.id))
        })
        .collect()
}

/// The game's kit: [`Kit`].
#[must_use]
pub fn kit(project: &Project) -> Kit {
    kit_in(project, &files(project))
}

/// [`kit`] over the [`files`] of a game.
#[must_use]
pub fn kit_in(project: &Project, files: &[String]) -> Kit {
    let mut tokens = theme_in(files)
        .map(|p| read(project, &p))
        .filter(Value::is_object)
        .unwrap_or_else(|| Value::Object(Map::new()));
    let mut slices = tokens
        .get("slices")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    slices.retain(|k, _| !k.starts_with('$'));
    let mut out = Kit::default();
    for (path, kind, id) in kit_files(files) {
        let value = read(project, path);
        if out.folder.is_none() {
            let at = path.rfind("/kit/").map_or(0, |i| i + 1);
            out.folder = Some(format!("{}kit", &path[..at]));
        }
        if let Some(part) = part_of(kind) {
            out.parts.insert(part.to_owned(), path.clone());
            let Some(map) = value.as_object() else {
                continue;
            };
            let obj = tokens.as_object_mut().expect("tokens is an object");
            if part == "sizes" {
                for (k, v) in map {
                    obj.insert(k.clone(), v.clone());
                }
                continue;
            }
            let group = obj.entry(part).or_insert_with(|| Value::Object(Map::new()));
            if !group.is_object() {
                *group = Value::Object(Map::new());
            }
            let group = group.as_object_mut().expect("just made an object");
            for (k, v) in map {
                let v = if part == "font" {
                    if let Some(file) = v.get("file").and_then(Value::as_str) {
                        out.font_files.insert(k.clone(), file.to_owned());
                    }
                    v.get("family").cloned().unwrap_or_else(|| v.clone())
                } else {
                    v.clone()
                };
                group.insert(k.clone(), v);
            }
        } else if let Some(id) = id
            && value.is_object()
        {
            let folder = path
                .rsplit_once("/kit/slices/")
                .and_then(|(_, rest)| rest.rsplit_once('/'))
                .map_or_else(String::new, |(f, _)| f.to_owned());
            out.slice_files.insert(id.clone(), (path.clone(), folder));
            slices.insert(id, value);
        }
    }
    tokens
        .as_object_mut()
        .expect("tokens is an object")
        .insert("slices".into(), Value::Object(slices));
    out.tokens = tokens;
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::create_dir_all(root.join(".daichi")).unwrap();
        std::fs::create_dir_all(root.join("src/ui")).unwrap();
        std::fs::write(
            root.join(".daichi/project.json"),
            r#"{"name":"t","engine":"phaser"}"#,
        )
        .unwrap();
        let project = Project::open(root).unwrap();
        (dir, project)
    }

    #[test]
    fn a_screen_is_found_by_id_with_its_states() {
        let (dir, project) = game();
        std::fs::write(
            dir.path().join("src/ui/shop.screen.json"),
            r#"{"states":{"default":{}},"root":{"type":"group"}}"#,
        )
        .unwrap();
        let shop = find(&project, ContentKind::Layout, "shop").unwrap();
        assert_eq!(shop, "src/ui/shop.screen.json");
        let states = screen_states(&project, &shop).unwrap();
        assert!(states.contains_key("default"));
        assert_eq!(find(&project, ContentKind::Actor, "shop"), None);
    }

    #[test]
    fn a_new_file_goes_where_the_game_keeps_its_kind() {
        let (dir, project) = game();
        let root = dir.path();
        let sources = |p: &Project| place(p, ContentKind::Economy, "sources");
        assert_eq!(sources(&project), "src/economy/sources.json");
        assert_eq!(place(&project, ContentKind::Tokens, ""), "src/theme.json");
        std::fs::create_dir_all(root.join("src/data/economy/curves")).unwrap();
        std::fs::write(
            root.join("src/data/economy/curves/xp.csv"),
            "level,xp\n1,5\n",
        )
        .unwrap();
        assert_eq!(sources(&project), "src/data/economy/sources.json");
        assert_eq!(
            place(&project, ContentKind::Curve, "xp"),
            "src/data/economy/curves/xp.csv"
        );
        assert_eq!(
            place(&project, ContentKind::SplitTests, ""),
            "src/split-tests.json"
        );
    }

    #[test]
    fn a_game_in_a_folder_keeps_its_files_and_pictures_there() {
        let (dir, project) = game();
        let root = dir.path();
        assert_eq!(served(&project), "public/");
        // The plan's own tables say nothing about where the game keeps its.
        std::fs::create_dir_all(root.join("docs/economy")).unwrap();
        std::fs::write(root.join("docs/economy/prices.csv"), "id,gold\n").unwrap();
        std::fs::create_dir_all(root.join("client/src")).unwrap();
        std::fs::write(
            root.join(".daichi/project.json"),
            r#"{"name":"t","engine":"phaser","run":{"client":{"vite":"client"}}}"#,
        )
        .unwrap();
        let project = Project::open(root).unwrap();
        assert_eq!(
            place(&project, ContentKind::Economy, "currencies"),
            "client/src/economy/currencies.json"
        );
        assert_eq!(served(&project), "client/public/");
    }

    #[test]
    fn an_engine_that_takes_files_from_one_folder_gets_them_there() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let write = |path: &str, text: &str| {
            std::fs::create_dir_all(root.join(path).parent().unwrap()).unwrap();
            std::fs::write(root.join(path), text).unwrap();
        };
        write(".daichi/project.json", r#"{"name":"t","engine":"box"}"#);
        write(
            ".daichi/engine/engine.json",
            r#"{ "id": "box", "files": ["box.txt"], "source": "Assets" }"#,
        );
        write("client/box.txt", "");
        let project = Project::open(root).unwrap();
        assert_eq!(
            place(&project, ContentKind::Sheet, "hero"),
            "client/Assets/characters/hero.sheet.json"
        );
    }
}
