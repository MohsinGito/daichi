//! The game's content files by id, wherever they live: its own files anywhere in its source
//! (`<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`, `economy/sources.json`…) first, then the
//! content folder a game on `@daichi/runtime` keeps (`ui/<id>.layout.json`, `kit/tokens.json`…).
//! Paths are project-relative; [`name`] gives the name edits and the live link use.

use std::collections::BTreeMap;

use daichi_project::content::{ContentKind, classify_content, classify_owned};
use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

use crate::loader;

/// Project-relative paths of the game's own content files.
#[must_use]
pub fn owned(project: &Project) -> Vec<String> {
    let mut out = daichi_index::owned_content(
        project.root(),
        &daichi_index::ScanConfig {
            content: project.config.content.clone(),
        },
    );
    out.sort();
    out
}

/// Every content file of `kind` as `id → path`: the game's own first, then the content folder's
/// (an id the game's own files have wins).
#[must_use]
pub fn list(project: &Project, kind: ContentKind) -> BTreeMap<String, String> {
    list_in(project, &owned(project), kind)
}

/// [`list`] over an already walked set of the game's own files.
#[must_use]
pub fn list_in(project: &Project, owned: &[String], kind: ContentKind) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    for rel in owned {
        if let Some(f) = classify_owned(rel).filter(|f| f.kind == kind)
            && let Some(id) = f.id
        {
            out.entry(id).or_insert_with(|| rel.clone());
        }
    }
    let content = project.content_dir();
    let prefix = &project.config.content;
    for dir in legacy_dirs(kind) {
        let Ok(rd) = std::fs::read_dir(content.join(dir)) else {
            continue;
        };
        for entry in rd.flatten() {
            let Some(file) = entry.file_name().to_str().map(str::to_owned) else {
                continue;
            };
            let inner = format!("{dir}/{file}");
            if let Some(f) = classify_content(&inner).filter(|f| f.kind == kind)
                && let Some(id) = f.id
            {
                out.entry(id).or_insert_with(|| format!("{prefix}/{inner}"));
            }
        }
    }
    out
}

/// Where the content folder keeps one kind.
fn legacy_dirs(kind: ContentKind) -> &'static [&'static str] {
    match kind {
        ContentKind::Layout => &["ui"],
        ContentKind::Actor => &["actors"],
        ContentKind::Component => &["kit/components"],
        ContentKind::Feel => &["feel"],
        ContentKind::Scene => &["scenes"],
        _ => &[],
    }
}

/// The file for one id, or `None` when the game has none.
#[must_use]
pub fn find(project: &Project, kind: ContentKind, id: &str) -> Option<String> {
    list(project, kind).remove(id)
}

/// Whether `path` is one of the game's own files rather than the content folder's.
#[must_use]
pub fn is_owned(project: &Project, path: &str) -> bool {
    !path.starts_with(&format!("{}/", project.config.content))
}

/// The name edits and the live link use for a project-relative path: inside the content
/// folder, relative to it; the game's own files led by `/`.
#[must_use]
pub fn name(project: &Project, path: &str) -> String {
    path.strip_prefix(&format!("{}/", project.config.content))
        .map_or_else(|| format!("/{path}"), str::to_owned)
}

/// The project-relative path for a content name ([`name`]'s inverse).
#[must_use]
pub fn path_of(project: &Project, name: &str) -> String {
    name.strip_prefix('/').map_or_else(
        || format!("{}/{name}", project.config.content),
        str::to_owned,
    )
}

/// A game on `@daichi/runtime` keeps its content in the content folder.
#[must_use]
pub fn on_runtime(project: &Project) -> bool {
    crate::runtime_pkg::state(project).wired
}

/// The game's theme (colours, fonts, text styles, slices): its own `theme.json`, else the
/// content folder's `kit/tokens.json` when there is one.
#[must_use]
pub fn theme(project: &Project) -> Option<String> {
    theme_in(project, &owned(project))
}

/// [`theme`] over an already walked set of the game's own files.
#[must_use]
pub fn theme_in(project: &Project, owned: &[String]) -> Option<String> {
    owned
        .iter()
        .find(|rel| classify_owned(rel).is_some_and(|f| f.kind == ContentKind::Tokens))
        .cloned()
        .or_else(|| {
            let legacy = format!("{}/kit/tokens.json", project.config.content);
            project.root().join(&legacy).is_file().then_some(legacy)
        })
}

/// Where a theme edit goes: the theme the game has, else a new one (the content folder's for a
/// game on the runtime).
#[must_use]
pub fn theme_to_write(project: &Project) -> String {
    theme(project).unwrap_or_else(|| {
        if on_runtime(project) {
            format!("{}/kit/tokens.json", project.config.content)
        } else {
            place(project, ContentKind::Tokens, "")
        }
    })
}

/// Where a content file is, or goes when the game has none yet (`economy/sources.json`,
/// `feel/<id>.feel.json`, `catalog/monetization.json`, `split-tests.json`…): the game's own, else
/// beside its other files of the kind, else in the folder of that name it already has content in,
/// else in its source folder.
#[must_use]
pub fn place(project: &Project, kind: ContentKind, id: &str) -> String {
    let owned = owned(project);
    let of_kind: Vec<(&String, Option<String>)> = owned
        .iter()
        .filter_map(|rel| Some((rel, classify_owned(rel).filter(|f| f.kind == kind)?.id)))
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
        _ => "theme.json".to_owned(),
    };
    if let Some((sibling, _)) = of_kind.first() {
        let name = file.rsplit('/').next().unwrap_or_default();
        let at = sibling.rfind('/').map_or(0, |i| i + 1);
        return format!("{}{name}", &sibling[..at]);
    }
    let folder = file.split_once('/').map(|(folder, _)| format!("{folder}/"));
    let beside = folder.and_then(|folder| {
        owned.iter().find_map(|rel| {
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
/// loader, else `src/` when there is one.
fn source_folder(project: &Project) -> String {
    if let Some(folder) = loader::find(project)
        .and_then(|dir| project.relative(dir.parent()?))
        .filter(|folder| !folder.is_empty())
    {
        return format!("{folder}/");
    }
    let src = project.root().join("src").is_dir();
    if src { "src/" } else { "" }.to_owned()
}

/// The folder the game is served from (`public/`, or `client/public/` when its page is in
/// `client/`), with a trailing `/`: content files name pictures, sounds and models from here.
#[must_use]
pub fn served(project: &Project) -> String {
    let source = source_folder(project);
    let page = source
        .match_indices('/')
        .map(|(at, _)| &source[..=at])
        .rfind(|folder| project.root().join(folder).join("index.html").is_file())
        .unwrap_or("");
    format!("{page}public/")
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
    let at = |kind| name(project, &place(project, kind, ""));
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

/// A screen's sample states and the file they are in: a screen file's own `states`, or the
/// content folder's `<id>.states.json` beside its layout.
#[must_use]
pub fn screen_states(project: &Project, screen: &str) -> (Option<Map<String, Value>>, String) {
    if let Some(base) = screen.strip_suffix(".layout.json") {
        let path = format!("{base}.states.json");
        let states = read(project, &path).as_object().cloned();
        return (states, path);
    }
    let states = read(project, screen)
        .get("states")
        .and_then(Value::as_object)
        .cloned();
    (states, screen.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::create_dir_all(root.join(".daichi/content/ui")).unwrap();
        std::fs::create_dir_all(root.join("src/ui")).unwrap();
        std::fs::write(
            root.join(".daichi/project.json"),
            r#"{"name":"t","engine":"phaser","content":".daichi/content"}"#,
        )
        .unwrap();
        let project = Project::open(root).unwrap();
        (dir, project)
    }

    #[test]
    fn finds_the_games_own_files_first_and_the_content_folders_after() {
        let (dir, project) = game();
        let root = dir.path();
        std::fs::write(
            root.join("src/ui/shop.screen.json"),
            r#"{"states":{"default":{}},"root":{"type":"group"}}"#,
        )
        .unwrap();
        std::fs::write(root.join(".daichi/content/ui/old.layout.json"), "{}").unwrap();
        std::fs::write(
            root.join(".daichi/content/ui/old.states.json"),
            r#"{"default":{}}"#,
        )
        .unwrap();
        let screens = list(&project, ContentKind::Layout);
        assert_eq!(screens["shop"], "src/ui/shop.screen.json");
        assert_eq!(screens["old"], ".daichi/content/ui/old.layout.json");
        assert_eq!(name(&project, &screens["shop"]), "/src/ui/shop.screen.json");
        assert_eq!(name(&project, &screens["old"]), "ui/old.layout.json");
        assert_eq!(
            path_of(&project, "/src/ui/shop.screen.json"),
            screens["shop"]
        );
        let (states, at) = screen_states(&project, &screens["shop"]);
        assert!(states.unwrap().contains_key("default"));
        assert_eq!(at, "src/ui/shop.screen.json");
        let (states, at) = screen_states(&project, &screens["old"]);
        assert!(states.unwrap().contains_key("default"));
        assert_eq!(at, ".daichi/content/ui/old.states.json");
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
        std::fs::create_dir_all(root.join("client/src/content-loader")).unwrap();
        std::fs::write(root.join("client/index.html"), "").unwrap();
        let manifest = root
            .join("client/src/content-loader")
            .join(loader::MANIFEST);
        std::fs::write(manifest, "{}").unwrap();
        assert_eq!(
            place(&project, ContentKind::Economy, "currencies"),
            "client/src/economy/currencies.json"
        );
        assert_eq!(served(&project), "client/public/");
    }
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

/// The kit's split files: the game's own (a `kit/` folder in its source), else the content
/// folder's `kit/`. Paths are project-relative.
fn kit_paths(project: &Project, owned: &[String]) -> Vec<(String, ContentKind, Option<String>)> {
    let mut out: Vec<(String, ContentKind, Option<String>)> = owned
        .iter()
        .filter_map(|rel| {
            let f = classify_owned(rel)?;
            (part_of(f.kind).is_some() || f.kind == ContentKind::Slice)
                .then(|| (rel.clone(), f.kind, f.id))
        })
        .collect();
    if !out.is_empty() {
        return out;
    }
    let content = project.content_dir();
    let kit = content.join("kit");
    for path in files_under(&kit) {
        let Some(inner) = fsutil::relative_slash(&content, &path) else {
            continue;
        };
        if let Some(f) = classify_content(&inner)
            && (part_of(f.kind).is_some() || f.kind == ContentKind::Slice)
        {
            out.push((format!("{}/{inner}", project.config.content), f.kind, f.id));
        }
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

/// The game's kit: [`Kit`].
#[must_use]
pub fn kit(project: &Project) -> Kit {
    kit_in(project, &owned(project))
}

/// [`kit`] over an already walked set of the game's own files.
#[must_use]
pub fn kit_in(project: &Project, owned: &[String]) -> Kit {
    let mut tokens = theme_in(project, owned)
        .map(|p| read(project, &p))
        .filter(Value::is_object)
        .unwrap_or_else(|| Value::Object(Map::new()));
    let mut slices = slices_of(project, &tokens);
    let mut out = Kit::default();
    for (path, kind, id) in kit_paths(project, owned) {
        let value = read(project, &path);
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

/// The one-file slices: the theme's `slices`, then the content folder's `kit/slices.json`.
fn slices_of(project: &Project, theme: &Value) -> Map<String, Value> {
    let mut out = theme
        .get("slices")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let legacy = read(
        project,
        &format!("{}/kit/slices.json", project.config.content),
    );
    for (k, v) in legacy.as_object().into_iter().flatten() {
        out.entry(k.clone()).or_insert_with(|| v.clone());
    }
    out.retain(|k, _| !k.starts_with('$'));
    out
}

/// Every file under `dir`, at any depth.
fn files_under(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return out;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            out.extend(files_under(&path));
        } else {
            out.push(path);
        }
    }
    out
}
