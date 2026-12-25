//! Two files with the same name (doc 29): a game's files are found by name wherever they are, so
//! the name is the id. Two screens called `shop`, two `wren` characters or two `theme.json` files
//! mean Daichi (and the game's loader) uses one and quietly skips the other. Each kind has its own
//! names: a `wren` character and a `wren` effect don't clash.

use std::collections::BTreeMap;

use daichi_project::Project;
use daichi_project::content::{ContentKind, classify};

use super::{Issue, Severity};

/// What a kind's files are called in a message.
fn noun(kind: ContentKind) -> &'static str {
    match kind {
        ContentKind::Layout => "screens",
        ContentKind::Actor => "actors",
        ContentKind::Feel => "effects",
        ContentKind::Config => "settings files",
        ContentKind::Rig => "characters",
        ContentKind::Sheet => "character sheets",
        ContentKind::Tokens => "colour and font files",
        ContentKind::Slice => "slices",
        ContentKind::Scene => "scenes",
        _ => "files",
    }
}

/// Same-name files among the game's content files, scene files and Scenarios. `content` is its
/// content files and `code` its code files, project-relative.
#[must_use]
pub fn findings(content: &[String], code: &[String]) -> Vec<Issue> {
    let mut seen: BTreeMap<(&'static str, String), Vec<&str>> = BTreeMap::new();
    for rel in content {
        if let Some(file) = classify(rel) {
            // `theme.json` and the kit's files have no id: there is one of each per game.
            let id = file.id.unwrap_or_else(|| format!("{:?}", file.kind));
            seen.entry((noun(file.kind), id)).or_default().push(rel);
        }
    }
    for rel in code {
        if let Some(id) = daichi_index::scenario_id(rel) {
            seen.entry(("Scenarios", id)).or_default().push(rel);
        } else if let Some(id) = daichi_index::scene_file_id(rel) {
            seen.entry(("scenes", id)).or_default().push(rel);
        }
    }
    let mut out = Vec::new();
    for ((noun, id), mut paths) in seen {
        if paths.len() < 2 {
            continue;
        }
        paths.sort_unstable();
        let first = paths[0];
        for other in &paths[1..] {
            out.push(Issue {
                severity: Severity::Warning,
                code: "name.duplicate".into(),
                message: format!(
                    "two {noun} are named {id:?} ({first} and {other}): only one is used. \
                     Rename one, and the places that use it by name."
                ),
                path: Some((*other).to_owned()),
                ..Issue::default()
            });
        }
    }
    out
}

/// [`findings`] for a project, walking its files.
#[must_use]
pub fn findings_for(project: &Project, code: &[String]) -> Vec<Issue> {
    findings(&crate::content_files::files(project), code)
}
