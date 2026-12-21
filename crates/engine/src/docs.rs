//! The game's docs (`docs/**/*.md`).

use daichi_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::{Error, Result};
use crate::util::split_frontmatter;

/// One doc in the Docs outline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DocEntry {
    /// Project-relative path.
    pub path: String,
    /// Path inside `docs` without `.md` (`gdd/combat`).
    pub id: String,
    pub title: String,
    /// `draft` or `decided` (frontmatter `status`), `draft` when absent.
    pub status: String,
    pub words: u32,
    /// Its first picture, project-relative (what its card shows).
    pub cover: Option<String>,
    /// Its opening words, as plain text (a card without a picture shows them).
    pub intro: String,
    /// The design board items it comes from (its `**Board:** home-screen, shop` line): its
    /// Board view zooms in on them.
    pub board: Vec<String>,
}

impl DocEntry {
    /// An entry for the doc at `path` (project-relative), read from its body.
    fn read(path: String, id: String, title: String, status: String, body: &str) -> Self {
        let cover = cover_of(&path, body);
        Self {
            words: u32::try_from(body.split_whitespace().count()).unwrap_or(u32::MAX),
            intro: intro_of(body),
            board: board_of(body),
            cover,
            path,
            id,
            title,
            status,
        }
    }
}

/// The first picture a doc shows (`![…](images/pets/shop.webp)`), project-relative; pictures on
/// the web don't count.
fn cover_of(path: &str, body: &str) -> Option<String> {
    let src = body.lines().find_map(|line| {
        let rest = &line[line.find("![")?..];
        let start = rest.find("](")? + 2;
        let end = rest[start..].find([')', ' '])? + start;
        Some(&rest[start..end])
    })?;
    if src.contains(':') {
        return None;
    }
    let mut parts: Vec<&str> = path.split('/').collect();
    parts.pop();
    for seg in src.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop()?;
            }
            seg => parts.push(seg),
        }
    }
    Some(parts.join("/"))
}

/// The board item ids a doc's `**Board:** home-screen, shop` line names, in order (backticks
/// around an id are dropped).
fn board_of(body: &str) -> Vec<String> {
    body.lines()
        .find_map(|line| line.trim().strip_prefix("**Board:**"))
        .map(|rest| {
            rest.split(',')
                .map(|id| id.trim().trim_matches('`').trim().to_owned())
                .filter(|id| !id.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

/// A doc's first paragraph as plain text, at most 240 chars: headings, pictures, tables and
/// code skipped, marks and link targets dropped.
fn intro_of(body: &str) -> String {
    let mut words: Vec<&str> = Vec::new();
    let mut code = false;
    for line in body.lines() {
        let t = line.trim();
        if t.starts_with("```") {
            code = !code;
            continue;
        }
        if code
            || t.starts_with('#')
            || t.starts_with("![")
            || t.starts_with('|')
            || t.starts_with("**Board:**")
        {
            continue;
        }
        if t.is_empty() {
            if words.is_empty() {
                continue;
            }
            break;
        }
        words.push(t.trim_start_matches(['>', '-', '*', ' ']));
    }
    let mut text = String::new();
    let joined = words.join(" ");
    let mut rest = joined.as_str();
    // `[label](target)` reads as its label.
    while let Some(open) = rest.find('[') {
        text.push_str(&rest[..open]);
        let after = &rest[open + 1..];
        match after.find("](").zip(after.find(')')) {
            Some((mid, close)) if mid < close => {
                text.push_str(&after[..mid]);
                rest = &after[close + 1..];
            }
            _ => {
                text.push('[');
                rest = after;
            }
        }
    }
    text.push_str(rest);
    let text = text.replace(['*', '`'], "");
    match text.char_indices().nth(240) {
        Some((i, _)) => format!("{}…", text[..i].trim_end()),
        None => text,
    }
}

/// Lists docs, the conventional ones first (brief, world, gdd, economy, decisions).
pub fn list(project: &Project) -> Result<Vec<DocEntry>> {
    let root = project.docs_dir();
    let mut out = Vec::new();
    walk(project, &root, &mut out);
    let order = |id: &str| {
        ["brief", "world", "gdd", "economy", "decisions"]
            .iter()
            .position(|p| id == *p || id.starts_with(&format!("{p}/")))
            .unwrap_or(9)
    };
    out.sort_by(|a, b| {
        order(&a.id)
            .cmp(&order(&b.id))
            .then_with(|| a.id.cmp(&b.id))
    });
    Ok(out)
}

/// The docs plus each skin's doc (`skins/<id>`), for the Docs reader. Skin docs are written by
/// the Reskin tab, so they read here but don't save here.
pub fn with_skins(project: &Project) -> Result<Vec<DocEntry>> {
    let mut out = list(project)?;
    for skin in crate::skins::list(project) {
        let text = std::fs::read_to_string(project.root().join(&skin.path)).unwrap_or_default();
        let (_, body) = split_frontmatter(&text);
        let status = if skin.status == crate::skins::SkinStatus::Draft {
            "draft"
        } else {
            "decided"
        };
        out.push(DocEntry::read(
            skin.path,
            format!("skins/{}", skin.id),
            skin.title,
            status.to_owned(),
            body,
        ));
    }
    Ok(out)
}

fn walk(project: &Project, root: &std::path::Path, out: &mut Vec<DocEntry>) {
    for path in daichi_project::fsutil::files_under(root, |_| false) {
        if path.extension().is_none_or(|e| e != "md") {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Some(rel) = project.relative(&path) else {
            continue;
        };
        let id = daichi_project::fsutil::relative_slash(root, &path)
            .unwrap_or_default()
            .trim_end_matches(".md")
            .to_owned();
        let status = status_of(&text);
        let (front, body) = split_frontmatter(&text);
        let title = title_of(front, body).unwrap_or_else(|| id.clone());
        out.push(DocEntry::read(rel, id, title, status, body));
    }
}

/// A doc's name: its `# heading`, else its frontmatter `title:` or `name:`.
fn title_of(front: Option<&str>, body: &str) -> Option<String> {
    let named = |key: &str| {
        front?
            .lines()
            .find_map(|l| l.strip_prefix(key))
            .map(|v| v.trim().trim_matches(['"', '\'']).to_owned())
            .filter(|v| !v.is_empty())
    };
    body.lines()
        .find_map(|l| l.strip_prefix("# "))
        .map(|t| t.trim().to_owned())
        .or_else(|| named("title:"))
        .or_else(|| named("name:"))
}

/// Saves a picture into a doc (`docs/features/pets.md`): it goes in the folder of pictures beside
/// the doc (`docs/features/images/pets/`) under a free name, and the doc names it by the path this
/// returns (`images/pets/shot.png`, as in `![shot](images/pets/shot.png)`).
pub fn save_picture(project: &Project, doc: &str, name: &str, bytes: &[u8]) -> Result<String> {
    let stem_of_doc = doc
        .strip_prefix("docs/")
        .and_then(|p| p.strip_suffix(".md"))
        .and_then(|p| p.rsplit('/').next())
        .ok_or_else(|| Error::Invalid(format!("{doc:?} is not a doc (docs/**/*.md)")))?;
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    let ext = ext.to_ascii_lowercase();
    if !["png", "jpg", "jpeg", "webp", "gif", "svg"].contains(&ext.as_str()) {
        return Err(Error::Invalid(format!("{name:?} is not a picture")));
    }
    let stem: String = stem
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    let stem = stem.trim_matches('-');
    let stem = if stem.is_empty() { "picture" } else { stem };
    let folder = format!("images/{stem_of_doc}");
    let path = project.resolve(doc)?;
    let dir = path.parent().unwrap_or(&path).join(&folder);
    let mut free = format!("{stem}.{ext}");
    let mut n = 1;
    while dir.join(&free).exists() {
        n += 1;
        free = format!("{stem}-{n}.{ext}");
    }
    daichi_project::fsutil::write_atomic(&dir.join(&free), bytes)?;
    Ok(format!("{folder}/{free}"))
}

/// A doc that matches a Docs search.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DocHit {
    /// The doc's id (`features/arena`).
    pub id: String,
    /// The `##` heading above the first matching line, if any.
    pub heading: Option<String>,
    /// The first matching line, trimmed of markdown marks.
    pub snippet: String,
    /// Lines that match.
    pub matches: u32,
}

/// Docs whose title, id or text hold every word of `query` (any case), title matches first.
pub fn search(project: &Project, query: &str, limit: usize) -> Result<Vec<DocHit>> {
    let words: Vec<String> = query.split_whitespace().map(str::to_lowercase).collect();
    if words.is_empty() {
        return Ok(Vec::new());
    }
    let mut hits = Vec::new();
    for doc in list(project)? {
        let Ok(text) = std::fs::read_to_string(project.root().join(&doc.path)) else {
            continue;
        };
        let (_, body) = split_frontmatter(&text);
        let lower = body.to_lowercase();
        let named = format!("{} {}", doc.title, doc.id).to_lowercase();
        if !words
            .iter()
            .all(|w| lower.contains(w.as_str()) || named.contains(w.as_str()))
        {
            continue;
        }
        let mut heading = None;
        let mut first: Option<(Option<String>, String)> = None;
        let mut matches = 0u32;
        for line in body.lines() {
            if let Some(h) = line.strip_prefix("## ") {
                heading = Some(h.trim().to_owned());
            }
            let l = line.to_lowercase();
            if line.starts_with("# ") || !words.iter().any(|w| l.contains(w.as_str())) {
                continue;
            }
            matches += 1;
            if first.is_none() {
                first = Some((heading.clone(), clean_line(line)));
            }
        }
        let (heading, snippet) = first.unwrap_or_default();
        let rank = u8::from(!words.iter().all(|w| named.contains(w.as_str())));
        hits.push((
            rank,
            DocHit {
                id: doc.id,
                heading,
                snippet,
                matches,
            },
        ));
    }
    hits.sort_by(|a, b| a.0.cmp(&b.0).then(b.1.matches.cmp(&a.1.matches)));
    Ok(hits.into_iter().take(limit).map(|(_, h)| h).collect())
}

/// A markdown line as plain text, at most 160 chars.
fn clean_line(line: &str) -> String {
    let t = line
        .trim()
        .trim_start_matches(['#', '-', '*', '>', '|', ' '])
        .replace(['*', '`'], "");
    match t.char_indices().nth(160) {
        Some((i, _)) => format!("{}…", &t[..i]),
        None => t,
    }
}

/// One entry of `decisions.md`: `## G3 · Daily reward is a calendar · 2026-10-30`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Decision {
    /// `G3`.
    pub id: String,
    pub title: String,
    pub date: Option<String>,
    pub body: String,
}

fn decisions_path(project: &Project) -> std::path::PathBuf {
    project.docs_dir().join("decisions.md")
}

/// Parses decision headings and their text.
#[must_use]
pub fn parse_decisions(text: &str) -> Vec<Decision> {
    let (_, body) = split_frontmatter(text);
    let mut out: Vec<Decision> = Vec::new();
    for line in body.lines() {
        if let Some(head) = line.strip_prefix("## ") {
            let parts: Vec<&str> = head.split(" · ").map(str::trim).collect();
            let (id, title, date) = match parts.as_slice() {
                [id, title, date, ..] => (*id, *title, Some((*date).to_owned())),
                [id, title] => (*id, *title, None),
                [title] => ("", *title, None),
                [] => continue,
            };
            out.push(Decision {
                id: id.to_owned(),
                title: title.to_owned(),
                date,
                body: String::new(),
            });
        } else if let Some(last) = out.last_mut() {
            if !last.body.is_empty() || !line.trim().is_empty() {
                last.body.push_str(line);
                last.body.push('\n');
            }
        }
    }
    for d in &mut out {
        d.body = d.body.trim().to_owned();
    }
    out
}

/// Every decision, oldest first.
pub fn decisions(project: &Project) -> Result<Vec<Decision>> {
    let path = decisions_path(project);
    if !path.is_file() {
        return Ok(Vec::new());
    }
    Ok(parse_decisions(&daichi_project::fsutil::read_to_string(
        &path,
    )?))
}

/// A doc's frontmatter `status` (`draft` when absent).
#[must_use]
pub fn status_of(text: &str) -> String {
    split_frontmatter(text)
        .0
        .and_then(|f| f.lines().find_map(|l| l.strip_prefix("status:")))
        .map_or_else(|| "draft".to_owned(), |s| s.trim().to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decisions_parse_and_number() {
        let text = "# Decisions\n\n## G1 · Portrait first · 2026-09-14\nPortrait.\n\n## G4 · Gems · 2026-11-04\nOne currency.\nWhy: readable.\n";
        let d = parse_decisions(text);
        assert_eq!(d.len(), 2);
        assert_eq!(d[0].id, "G1");
        assert_eq!(d[0].title, "Portrait first");
        assert_eq!(d[0].date.as_deref(), Some("2026-09-14"));
        assert_eq!(d[1].body, "One currency.\nWhy: readable.");
        assert_eq!(status_of("---\nstatus: decided\n---\n# T"), "decided");
        assert_eq!(status_of("# T"), "draft");
    }

    #[test]
    fn a_doc_names_the_board_items_it_comes_from() {
        let body = "# Pets\n\n**Board:** home-screen, `shop` ,\n\nPets follow you.\n";
        assert_eq!(board_of(body), ["home-screen", "shop"]);
        assert_eq!(board_of("# Pets\n\nNo board here."), Vec::<String>::new());
    }

    #[test]
    fn a_doc_card_shows_its_first_picture_and_opening_words() {
        let body = "# Pets\n\n> **Draft.** See [the shop](shop.md) and `pet_id`.\n\n## Rules\n\n![Shop](images/pets/shop.webp)\n";
        assert_eq!(
            cover_of("docs/features/pets.md", body).as_deref(),
            Some("docs/features/images/pets/shop.webp")
        );
        assert_eq!(
            cover_of("docs/features/pets.md", "![x](../art/a.png)").as_deref(),
            Some("docs/art/a.png")
        );
        assert_eq!(cover_of("docs/a.md", "![x](https://e.com/a.png)"), None);
        assert_eq!(intro_of(body), "Draft. See the shop and pet_id.");
        assert_eq!(
            intro_of("**Board:** shop\n\nPets follow you."),
            "Pets follow you."
        );
        assert_eq!(
            title_of(Some("name: \"Feats\""), "Intro."),
            Some("Feats".into())
        );
        assert_eq!(title_of(Some("name: x"), "# Pets\n"), Some("Pets".into()));
        assert_eq!(title_of(None, "Intro."), None);
    }

    #[test]
    fn pictures_go_beside_their_doc_under_free_names() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let save = |doc: &str, name: &str| save_picture(&project, doc, name, b"png");
        assert_eq!(
            save("docs/features/pets.md", "My Shot.PNG").unwrap(),
            "images/pets/my-shot.png"
        );
        assert_eq!(
            save("docs/features/pets.md", "My Shot.PNG").unwrap(),
            "images/pets/my-shot-2.png"
        );
        assert_eq!(
            save("docs/brief.md", "pasted.png").unwrap(),
            "images/brief/pasted.png"
        );
        assert!(
            dir.path()
                .join("docs/features/images/pets/my-shot-2.png")
                .is_file()
        );
        assert!(save("docs/brief.md", "notes.txt").is_err());
        assert!(save(".daichi/x.md", "a.png").is_err());
    }
}
