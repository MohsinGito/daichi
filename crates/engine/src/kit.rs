//! The game's theme and kit: direct
//! edits (0 tokens) and what an edit affects (doc 02, sync-back).

use daichi_index::Index;
use daichi_project::content::{ContentKind, name_of};
use daichi_project::{ContentRef, Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::checks::{Issue, Severity, lint};
use crate::error::{Error, Result};

/// The kit's tokens (an empty object when the game has none): colours, fonts, text styles, sizes
/// and `slices`, merged from the split kit files over the one-file theme
/// ([`crate::content_files::kit`]).
pub fn load_tokens(project: &Project) -> Result<Value> {
    Ok(crate::content_files::kit(project).tokens)
}

/// The kit as the Kit view reads it: [`load_tokens`] plus where each part is saved.
///
/// - `$file`: the one-file theme (edits to groups without a split file go here).
/// - `$kit`: the kit folder, when the game has split kit files.
/// - `$parts`: token group (`color`, `text`, `font`, `sizes`) → its split file.
/// - `$sliceFiles`: slice id → `{ file, folder }` for slices kept one per file.
/// - `$fontFiles`: font name → its font file.
///
/// File names are the ones edits use ([`name_of`]).
pub fn with_file(project: &Project) -> Result<Value> {
    let kit = crate::content_files::kit(project);
    let mut tokens = kit.tokens;
    let theme = theme_to_write(project);
    if let Some(obj) = tokens.as_object_mut() {
        obj.insert("$file".into(), Value::String(name_of(&theme)));
        if let Some(folder) = &kit.folder {
            obj.insert("$kit".into(), Value::String(name_of(folder)));
        }
        let parts: serde_json::Map<String, Value> = kit
            .parts
            .iter()
            .map(|(k, p)| (k.clone(), Value::String(name_of(p))))
            .collect();
        obj.insert("$parts".into(), Value::Object(parts));
        let slice_files: serde_json::Map<String, Value> = kit
            .slice_files
            .iter()
            .map(|(id, (p, folder))| {
                (
                    id.clone(),
                    serde_json::json!({ "file": name_of(p), "folder": folder }),
                )
            })
            .collect();
        obj.insert("$sliceFiles".into(), Value::Object(slice_files));
        let font_files: serde_json::Map<String, Value> = kit
            .font_files
            .into_iter()
            .map(|(k, f)| (k, Value::String(f)))
            .collect();
        obj.insert("$fontFiles".into(), Value::Object(font_files));
    }
    Ok(tokens)
}

/// Where an edit of the one-file theme goes: the one the game has, else a new one.
fn theme_to_write(project: &Project) -> String {
    crate::content_files::place(project, ContentKind::Tokens, "")
}

/// Sizes kept in `kit/sizes.json` when the kit is split.
const SIZE_KEYS: [&str; 6] = ["design", "space", "radius", "touch", "safeArea", "stroke"];

/// Sets one token by path (`["text", "title", "size"]`), keeping the file's key order. With a
/// split kit the token goes to its kind's file (`kit/texts.json`), else to the one-file theme.
pub fn set_token(project: &Project, path: &[String], value: Value) -> Result<Value> {
    if path.is_empty() || path.iter().any(|p| p.is_empty() || p.starts_with('$')) {
        return Err(Error::Invalid("token path must name a token".into()));
    }
    let kit = crate::content_files::kit(project);
    let group = path[0].as_str();
    let (file, inner): (String, &[String]) = match kit.folder.as_deref() {
        Some(folder) if matches!(group, "color" | "text" | "font") => {
            let part = match group {
                "color" => "colors",
                "text" => "texts",
                _ => "fonts",
            };
            let file = kit
                .parts
                .get(group)
                .cloned()
                .unwrap_or_else(|| format!("{folder}/{part}.json"));
            (file, &path[1..])
        }
        Some(folder) if SIZE_KEYS.contains(&group) => {
            let file = kit
                .parts
                .get("sizes")
                .cloned()
                .unwrap_or_else(|| format!("{folder}/sizes.json"));
            (file, path)
        }
        _ => (theme_to_write(project), path),
    };
    if inner.is_empty() {
        return Err(Error::Invalid("token path must name a token".into()));
    }
    let full = project.root().join(&file);
    let mut doc: Value = if full.is_file() {
        fsutil::read_json(&full)?
    } else {
        Value::Object(serde_json::Map::new())
    };
    let mut node = &mut doc;
    for key in &inner[..inner.len() - 1] {
        let obj = node
            .as_object_mut()
            .ok_or_else(|| Error::Invalid(format!("{key} is not an object")))?;
        node = obj
            .entry(key.clone())
            .or_insert_with(|| Value::Object(serde_json::Map::new()));
    }
    let last = inner.last().expect("checked non-empty");
    node.as_object_mut()
        .ok_or_else(|| Error::Invalid("token parent is not an object".into()))?
        .insert(last.clone(), value);
    if inner.len() == path.len() && !file.ends_with("/sizes.json") {
        let issues = daichi_project::schema::validate("tokens", &doc);
        if let Some(first) = issues.first() {
            return Err(Error::Invalid(format!(
                "the theme would be invalid: {} {}",
                first.pointer, first.message
            )));
        }
    }
    fsutil::write_json(&full, &doc)?;
    load_tokens(project)
}

/// What a kit or Direction change touches.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Affects {
    pub token: String,
    /// Screens and actors that use the token: directly, through a style or by placing an actor.
    pub items: Vec<String>,
    /// Lint errors in those screens right now.
    pub failing: Vec<Issue>,
}

/// Lists what uses `token` (`style:title`, `color:cream`, `slice:panel-wood`, or `text.title`).
pub fn affects(project: &Project, index: &Index, token: &str) -> Result<Affects> {
    let reference = normalize_token(token)?;
    let mut targets = vec![reference.key()];
    if reference.kind == daichi_project::content::RefKind::Color {
        // Colours reach layouts through the text styles that use them.
        for usage in index.uses(&reference.key())? {
            if let Some(from) = usage.from_ref.filter(|f| f.starts_with("style:")) {
                targets.push(from);
            }
        }
    }
    let mut items = Vec::new();
    while let Some(target) = targets.pop() {
        for usage in index.uses(&target)? {
            let Some(from) = usage.from_ref.filter(|f| !items.contains(f)) else {
                continue;
            };
            // What places an affected actor is affected too.
            if from.starts_with("actor:") {
                targets.push(from.clone());
            } else if !from.starts_with("ui:") {
                continue;
            }
            items.push(from);
        }
    }
    items.sort();
    let layouts: Vec<&str> = items.iter().filter_map(|i| i.strip_prefix("ui:")).collect();
    let failing = lint::lint_layouts(project, &layouts)
        .into_iter()
        .flat_map(|l| l.issues)
        .filter(|i| i.severity == Severity::Error)
        .collect();
    Ok(Affects {
        token: reference.key(),
        items,
        failing,
    })
}

fn normalize_token(token: &str) -> Result<ContentRef> {
    if let Ok(r) = token.parse::<ContentRef>() {
        return Ok(r);
    }
    let (group, name) = token
        .split_once('.')
        .ok_or_else(|| Error::Invalid(format!("unknown token {token:?}")))?;
    let name = name.split('.').next().unwrap_or(name);
    let kind = match group {
        "text" => daichi_project::content::RefKind::Style,
        "color" => daichi_project::content::RefKind::Color,
        "font" => daichi_project::content::RefKind::Font,
        "slice" | "slices" => daichi_project::content::RefKind::Slice,
        _ => return Err(Error::Invalid(format!("unknown token group {group:?}"))),
    };
    Ok(ContentRef::new(kind, name))
}

/// What [`split`] did.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct SplitReport {
    /// The kit folder (project-relative).
    pub folder: String,
    pub written: Vec<String>,
    pub removed: Vec<String>,
}

/// Moves a one-file kit (`theme.json`) into a kit folder beside it: `colors.json`, `texts.json`,
/// `fonts.json`, `sizes.json` and one file per slice under `slices/<folder>/`, the folder being the
/// first word slices share (`dialogue-box` → `dialogue/`). Split files already there keep their
/// values.
pub fn split(project: &Project) -> Result<SplitReport> {
    use crate::content_files as files;
    let theme = files::theme(project);
    let kit = files::kit(project);
    let folder = kit.folder.clone().unwrap_or_else(|| {
        let theme = theme_to_write(project);
        theme
            .rsplit_once('/')
            .map_or_else(|| "kit".to_owned(), |(dir, _)| format!("{dir}/kit"))
    });
    let base = theme
        .as_ref()
        .map(|t| files::read(project, t))
        .filter(Value::is_object)
        .unwrap_or_else(|| Value::Object(serde_json::Map::new()));
    let mut report = SplitReport {
        folder: folder.clone(),
        ..SplitReport::default()
    };
    let write = |rel: &str, add: &serde_json::Map<String, Value>, report: &mut SplitReport| {
        if add.is_empty() {
            return Ok::<(), Error>(());
        }
        let full = project.root().join(rel);
        let mut doc = fsutil::read_json::<Value>(&full)
            .ok()
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();
        for (k, v) in add {
            doc.entry(k.clone()).or_insert_with(|| v.clone());
        }
        fsutil::write_json(&full, &Value::Object(doc))?;
        report.written.push(rel.to_owned());
        Ok(())
    };
    let group = |key: &str| {
        base.get(key)
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default()
    };
    write(
        &format!("{folder}/colors.json"),
        &group("color"),
        &mut report,
    )?;
    write(&format!("{folder}/texts.json"), &group("text"), &mut report)?;
    write(&format!("{folder}/fonts.json"), &group("font"), &mut report)?;
    let sizes: serde_json::Map<String, Value> = base
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(k, _)| !matches!(k.as_str(), "color" | "text" | "font" | "slices"))
        .filter(|(k, _)| !k.starts_with('$'))
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    write(&format!("{folder}/sizes.json"), &sizes, &mut report)?;
    // Slices not yet in their own file.
    let mut loose: Vec<(String, Value)> = kit
        .tokens
        .get("slices")
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
        .filter(|(id, _)| !kit.slice_files.contains_key(*id))
        .map(|(id, v)| (id.clone(), v.clone()))
        .collect();
    loose.sort_by(|a, b| a.0.cmp(&b.0));
    let ids: Vec<&str> = loose.iter().map(|(id, _)| id.as_str()).collect();
    for (id, def) in &loose {
        let sub = slice_folder(id, &ids);
        let rel = format!("{folder}/slices/{sub}/{id}.slice.json");
        fsutil::write_json(&project.root().join(&rel), def)?;
        report.written.push(rel);
    }
    if let Some(old) = theme {
        std::fs::remove_file(project.root().join(&old))
            .map_err(|e| Error::Invalid(e.to_string()))?;
        report.removed.push(old);
    }
    Ok(report)
}

/// The folder a slice goes in: the first word of its id when another slice shares it, else
/// `other`.
fn slice_folder(id: &str, all: &[&str]) -> String {
    let word = |s: &str| s.split(['-', '_']).next().unwrap_or(s).to_owned();
    let w = word(id);
    let shared = all.iter().filter(|o| word(o) == w).count() > 1;
    if shared && w != id {
        w
    } else {
        "other".to_owned()
    }
}

#[cfg(test)]
mod split_tests {
    use super::*;

    #[test]
    fn splits_a_theme_into_files_and_folders() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::create_dir_all(root.join(".daichi")).unwrap();
        std::fs::create_dir_all(root.join("src/ui")).unwrap();
        std::fs::write(
            root.join(".daichi/project.json"),
            r#"{"name":"t","engine":"phaser"}"#,
        )
        .unwrap();
        std::fs::write(
            root.join("src/ui/theme.json"),
            r##"{"color":{"ink":"#000"},"text":{"title":{"size":40}},"font":{"body":"Arial"},"radius":{"s":8},
                "slices":{"dialogue-box":{"image":"a.png"},"dialogue-reply":{"image":"b.png"},"panel":{"image":"c.png"}}}"##,
        )
        .unwrap();
        let project = Project::open(root).unwrap();
        let report = split(&project).unwrap();
        assert_eq!(report.folder, "src/ui/kit");
        assert!(!root.join("src/ui/theme.json").exists());
        assert!(
            root.join("src/ui/kit/slices/dialogue/dialogue-box.slice.json")
                .is_file()
        );
        assert!(
            root.join("src/ui/kit/slices/other/panel.slice.json")
                .is_file()
        );
        let tokens = load_tokens(&project).unwrap();
        assert_eq!(tokens["color"]["ink"], "#000");
        assert_eq!(tokens["radius"]["s"], 8);
        assert_eq!(tokens["slices"]["panel"]["image"], "c.png");
        // Edits land in the kind's file.
        set_token(&project, &["color".into(), "ink".into()], "#111".into()).unwrap();
        let colors: Value = fsutil::read_json(&root.join("src/ui/kit/colors.json")).unwrap();
        assert_eq!(colors["ink"], "#111");
        let kit = with_file(&project).unwrap();
        assert_eq!(kit["$parts"]["color"], "/src/ui/kit/colors.json");
        assert_eq!(
            kit["$sliceFiles"]["panel"]["file"],
            "/src/ui/kit/slices/other/panel.slice.json"
        );
        assert_eq!(kit["$sliceFiles"]["panel"]["folder"], "other");
    }
}
