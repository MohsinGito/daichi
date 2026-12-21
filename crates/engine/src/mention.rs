//! What the user `@`-mentioned, for the agent: one short entry per item, enough to know what it is
//! and where to read more. Used by a new session's brief and by every later message in it.

use std::fmt::Write as _;
use std::path::Path;

use daichi_index::{Index, Item};
use daichi_project::{ContentRef, Project};
use serde_json::Value;

use crate::error::Result;
use crate::util::split_frontmatter;

/// Most characters of an item's words (a task's why, a doc's opening, a request's line) an
/// entry quotes.
const MAX_EXCERPT: usize = 400;

/// One mentioned item as the dock sends it: `label<TAB>ref` (the message names it `@label`), or
/// a bare ref.
#[must_use]
pub fn split(entry: &str) -> (Option<&str>, &str) {
    match entry.split_once('\t') {
        Some((label, r)) if !label.trim().is_empty() => (Some(label.trim()), r.trim()),
        Some((_, r)) => (None, r.trim()),
        None => (None, entry.trim()),
    }
}

/// The `@kind:id` refs in a message typed at an agent's prompt (dropped there from Daichi, where a
/// space in a ref comes as `%20`), in order, each once.
#[must_use]
pub fn refs_in(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        let Some(r) = word.trim_start_matches(['(', '"', '\'']).strip_prefix('@') else {
            continue;
        };
        let r = r.trim_end_matches([',', '.', ';', ':', ')', '?', '!', '"', '\'']);
        let Some((kind, id)) = r.split_once(':') else {
            continue;
        };
        if kind.is_empty() || !kind.bytes().all(|b| b.is_ascii_lowercase()) || id.is_empty() {
            continue;
        }
        let r = r.replace("%20", " ");
        if !out.contains(&r) {
            out.push(r);
        }
    }
    out
}

/// The `Mentioned` block for `refs` (`kind:id[@state]`, or `label<TAB>ref`), empty when there are
/// none: one line per item, keyed by the `@label` the message uses, with where it is.
pub fn describe(project: &Project, index: &Index, refs: &[String]) -> Result<String> {
    describe_under(
        project,
        index,
        refs,
        "What they pointed at (each @name in their message, and where it is):",
    )
}

/// [`describe`] under its own first line (a comment's: where the things it is on live).
pub fn describe_under(
    project: &Project,
    index: &Index,
    refs: &[String],
    header: &str,
) -> Result<String> {
    let mut out = String::new();
    let mut seen = Vec::new();
    for (label, raw) in refs.iter().map(|r| split(r)) {
        if raw.is_empty() || seen.contains(&raw) {
            continue;
        }
        seen.push(raw);
        if out.is_empty() {
            out.push_str(header);
            out.push('\n');
        }
        // What a line starts with: the message's `@name`, else the ref.
        let head = label.map_or_else(|| raw.to_owned(), |l| format!("@{l}"));
        // A game file from Assets: what it is and what uses it.
        if let Some(entry) = raw
            .strip_prefix("file:")
            .filter(|p| !p.contains('#'))
            .and_then(|p| asset_entry(index, p).transpose())
        {
            let _ = write!(out, "- {head}{}", entry?);
            continue;
        }
        // A file, or a piece of a character being made, dragged in from its tab.
        if let Some(entry) = studio_entry(project, raw) {
            let _ = write!(out, "- {head}");
            out.push_str(&entry);
            continue;
        }
        let Ok(target) = raw.parse::<ContentRef>() else {
            let _ = writeln!(out, "- {head}");
            continue;
        };
        let Some(item) = index.item(&target.key())? else {
            let _ = writeln!(out, "- {head} ({raw}): not found (deleted or not made yet)");
            continue;
        };
        let _ = write!(out, "- {head}");
        if label.is_some() {
            let _ = write!(out, " = {raw}");
        }
        if let Some(title) = item.title.as_deref().filter(|t| *t != item.id) {
            let _ = write!(out, " \"{title}\"");
        }
        let line = item
            .line
            .filter(|l| *l > 1)
            .map(|l| format!(":{l}"))
            .unwrap_or_default();
        let _ = write!(out, " `{}{line}`", item.path);
        let mut notes = Vec::new();
        if let Some(category) = item.category.as_deref() {
            notes.push(category.to_owned());
        }
        if item.kind == "ui" {
            let states = index.states(&item.id)?;
            if !states.is_empty() {
                notes.push(format!("states: {}", states.join(", ")));
            }
        }
        let uses = index.uses(&target.key())?.len();
        if uses > 0 {
            notes.push(format!(
                "used in {uses} place{}",
                if uses == 1 { "" } else { "s" }
            ));
        }
        if !notes.is_empty() {
            let _ = write!(out, " ({})", notes.join("; "));
        }
        out.push('\n');
        if let Some(words) = excerpt(project, &item) {
            let _ = writeln!(out, "  {words}");
        }
        out.push_str(&studio_details(project, &item.kind, &item.id));
    }
    Ok(out)
}

/// Most places an asset's entry names as its users.
const MAX_USERS: usize = 8;

/// A picture, video, sound, model or font the index lists: its kind, size and what names it
/// (content items, or code by file and line). `None` for any other file.
fn asset_entry(index: &Index, path: &str) -> Result<Option<String>> {
    let path = path.trim_start_matches("./");
    let Some(asset) = index.assets()?.into_iter().find(|a| a.path == path) else {
        return Ok(None);
    };
    let mut out = format!(": {} `{path}` (", asset.kind.as_str());
    if let (Some(w), Some(h)) = (asset.width, asset.height) {
        let _ = write!(out, "{w}×{h}, ");
    }
    let _ = write!(out, "{} KB)", asset.bytes.div_ceil(1024));
    // Content names a file as the game loads it: the end of its path.
    let mut users: Vec<String> = Vec::new();
    for u in index.refs_of_kind("asset")? {
        let id = u
            .to_ref
            .trim_start_matches("asset:")
            .trim_start_matches(['.', '/']);
        if id.is_empty() || !(path == id || path.ends_with(&format!("/{id}"))) {
            continue;
        }
        let user = u.from_ref.clone().unwrap_or_else(|| match u.line {
            Some(l) => format!("{}:{l}", u.path),
            None => u.path.clone(),
        });
        if !users.contains(&user) {
            users.push(user);
        }
    }
    if users.is_empty() {
        out.push_str(", no game file names it");
    } else {
        let more = users.len().saturating_sub(MAX_USERS);
        users.truncate(MAX_USERS);
        let _ = write!(out, ", used by {}", users.join(", "));
        if more > 0 {
            let _ = write!(out, " and {more} more");
        }
    }
    out.push('\n');
    Ok(Some(out))
}

/// Most entries a folder lists.
const MAX_LISTED: usize = 24;

/// `.daichi/characters/<id>`, project-relative.
fn character_dir(project: &Project, id: &str) -> String {
    project
        .relative(&project.meta_dir().join("characters").join(id))
        .unwrap_or_else(|| format!(".daichi/characters/{id}"))
}

/// A folder's files and subfolders (a subfolder with how many files), sorted, at most
/// [`MAX_LISTED`].
fn listing(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_str()?.to_owned();
            if name.starts_with('.') {
                return None;
            }
            Some(if e.path().is_dir() {
                let n = std::fs::read_dir(e.path()).map_or(0, Iterator::count);
                format!("{name}/ ({n})")
            } else {
                name
            })
        })
        .collect();
    names.sort();
    if names.len() > MAX_LISTED {
        let more = names.len() - MAX_LISTED;
        names.truncate(MAX_LISTED);
        names.push(format!("… {more} more"));
    }
    names
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// One place in a file (`file:<path>#<spot>`): a line (`#L12`) and its words, or one value of a
/// JSON file (`#/steps/2`, a JSON pointer) and what it holds.
fn file_spot(project: &Project, rel: &str, spot: &str) -> String {
    let full = project.root().join(rel);
    let Ok(text) = std::fs::read_to_string(&full) else {
        return format!(": `{rel}` not found (deleted or not made yet)\n");
    };
    if let Some(n) = spot.strip_prefix('L').and_then(|n| n.parse::<usize>().ok()) {
        let line = text
            .lines()
            .nth(n.saturating_sub(1))
            .unwrap_or_default()
            .trim();
        return format!(": line {n} of `{rel}`\n  {}\n", clip(line, MAX_LINE));
    }
    let Ok(json) = serde_json::from_str::<Value>(&text) else {
        return format!(": `{rel}` at `{spot}`\n");
    };
    match json.pointer(spot) {
        Some(v) => format!(
            ": `{rel}` at `{spot}`\n  {}\n",
            clip(&v.to_string(), MAX_EXCERPT)
        ),
        None => format!(": `{rel}` at `{spot}`: not there any more\n"),
    }
}

/// Where a character's or move's files are, beyond its item's own file.
fn studio_details(project: &Project, kind: &str, id: &str) -> String {
    let mut out = String::new();
    match kind {
        "character" => {
            let rel = character_dir(project, id);
            let dir = project.root().join(&rel);
            if dir.is_dir() {
                let _ = writeln!(out, "  folder `{rel}/`: {}", listing(&dir).join(", "));
            }
            let shipped = project
                .content_dir()
                .join("characters")
                .join(format!("{id}.character.json"));
            if let Some(rel) = shipped
                .is_file()
                .then(|| project.relative(&shipped))
                .flatten()
            {
                let _ = writeln!(out, "  in the game: `{rel}`");
            }
        }
        "move" => {
            if let Some((character, name)) = id.split_once('/') {
                let rel = format!(
                    "{}/moves/{name}.move.json",
                    character_dir(project, character)
                );
                if project.root().join(&rel).is_file() {
                    let _ = writeln!(
                        out,
                        "  move file `{rel}` (character `character:{character}`)"
                    );
                }
            }
        }
        _ => {}
    }
    out
}

/// A dragged-in thing the index doesn't hold: `file:<path>` (a file or folder),
/// `part:<character>/<piece>` and `outfit:<character>/<name>` (from the character's `body.json`),
/// `demo:<id>[/<move>]` (a demo character or one of its moves), `node:<file>#<pointer>` or
/// `node:<code line>` (a thing in the running game, from Play's outline), `action:<id>` (a button
/// in Play › Actions), `work:<rel>` (a Studio work, under `.daichi/studio/`).
fn studio_entry(project: &Project, raw: &str) -> Option<String> {
    let (kind, rest) = raw.split_once(':')?;
    let mut out = String::new();
    match kind {
        "work" => {
            let what = crate::studio::describe_work(project, rest)
                .unwrap_or_else(|| format!("the Studio work `{rest}`, not found (deleted)"));
            let _ = writeln!(out, ": {what}");
        }
        "file" => {
            if let Some((rel, spot)) = rest.split_once('#') {
                return Some(file_spot(project, rel, spot));
            }
            let path = Path::new(rest);
            let full = if path.is_absolute() {
                path.to_path_buf()
            } else {
                project.root().join(rest)
            };
            if full.is_dir() {
                let _ = writeln!(out, ": folder `{rest}/` — {}", listing(&full).join(", "));
            } else if let Ok(meta) = std::fs::metadata(&full) {
                let _ = writeln!(out, ": file `{rest}` ({} KB)", meta.len().div_ceil(1024));
            } else {
                let _ = writeln!(out, ": `{rest}` not found (deleted or not made yet)");
            }
        }
        "request" => return request_entry(project, rest),
        "study" => return Some(study_entry(project, rest)),
        "demo" => return Some(demo_entry(rest)),
        "node" => return Some(node_entry(project, rest)),
        "action" => return Some(action_entry(project, rest)),
        "part" | "outfit" => {
            let (character, name) = rest.split_once('/')?;
            let body_rel = format!("{}/body.json", character_dir(project, character));
            let body = read_json(&project.root().join(&body_rel));
            let list = if kind == "part" { "pieces" } else { "outfits" };
            let found = body
                .as_ref()
                .and_then(|b| b.get(list))
                .and_then(Value::as_array)
                .and_then(|a| {
                    a.iter()
                        .find(|p| p.get("name").and_then(Value::as_str) == Some(name))
                });
            let what = if kind == "part" { "part" } else { "outfit" };
            let _ = write!(
                out,
                ": the {what} `{name}` of `character:{character}`, in `{body_rel}` ({list})"
            );
            let Some(found) = found else {
                out.push_str(": not found there\n");
                return Some(out);
            };
            out.push('\n');
            let text = |k: &str| found.get(k).and_then(Value::as_str);
            let dir = character_dir(project, character);
            if kind == "part" {
                let mut notes = Vec::new();
                if let Some(image) = text("image") {
                    notes.push(format!("image `{dir}/{image}`"));
                }
                if let Some(joint) = text("joint") {
                    notes.push(format!("on joint {joint}"));
                }
                if let Some(to) = text("to") {
                    notes.push(format!("bends to {to}"));
                }
                if let Some(outfit) = text("outfit") {
                    notes.push(format!("outfit {outfit}"));
                }
                if found.get("hidden").and_then(Value::as_bool) == Some(true) {
                    notes.push("hidden".to_owned());
                }
                let _ = writeln!(out, "  {}", notes.join("; "));
            } else {
                let looks: Vec<String> = found
                    .get("looks")
                    .and_then(Value::as_object)
                    .into_iter()
                    .flatten()
                    .filter_map(|(piece, img)| Some(format!("{piece} → `{dir}/{}`", img.as_str()?)))
                    .collect();
                if !looks.is_empty() {
                    let _ = writeln!(out, "  looks: {}", looks.join(", "));
                }
                if let Some(notes) = text("notes") {
                    let _ = writeln!(out, "  {notes}");
                }
            }
        }
        _ => return None,
    }
    Some(out)
}

/// A button in Play › Actions (`action:<id>`): its file, picture, whether it needs the running game,
/// and what the user fills in.
fn action_entry(project: &Project, id: &str) -> String {
    let Some(a) = crate::actions::list(project)
        .actions
        .into_iter()
        .find(|a| a.id == id)
    else {
        return format!(
            ": the action `{id}`, not found in `.daichi/actions/` (deleted or renamed)\n"
        );
    };
    let mut out = format!(
        ": the action \"{}\" (Play › Actions, the daichi-test skill), file `{}`; {}",
        a.name,
        a.path,
        if a.needs_game {
            "runs inside the running game"
        } else {
            "runs in Node without the game (`needsGame = false`)"
        }
    );
    match &a.icon {
        Some(icon) => {
            let _ = write!(out, "; picture `{icon}`");
        }
        None => out.push_str("; no picture yet"),
    }
    out.push('\n');
    if let Some(d) = &a.description {
        let _ = writeln!(out, "  {d}");
    }
    let inputs: Vec<String> = a
        .inputs
        .as_ref()
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
        .map(|(key, f)| {
            let mut s = format!(
                "{key} ({}",
                f.get("type").and_then(Value::as_str).unwrap_or("?")
            );
            if let Some(opts) = f.get("options").and_then(Value::as_array) {
                let opts: Vec<String> = opts
                    .iter()
                    .map(|o| o.as_str().map_or_else(|| o.to_string(), str::to_owned))
                    .collect();
                let _ = write!(s, ": {}", opts.join(", "));
            }
            if let Some(d) = f.get("default") {
                let _ = write!(s, ", default {d}");
            }
            s.push(')');
            s
        })
        .collect();
    if !inputs.is_empty() {
        let _ = writeln!(out, "  inputs: {}", inputs.join("; "));
    }
    out
}

/// A thing in the running game (`node:<file>#<pointer>`, or `node:<code line>` when code made
/// it): where it is set. A file starting with `/` is the game's own; others are in its content.
fn node_entry(project: &Project, rest: &str) -> String {
    let Some((file, pointer)) = rest.split_once('#') else {
        return format!(": a thing in the game, made by code at `{rest}`\n");
    };
    let path = file.strip_prefix('/').map_or_else(
        || {
            let full = project.content_dir().join(file);
            project.relative(&full).unwrap_or_else(|| file.to_owned())
        },
        str::to_owned,
    );
    let at = if pointer.is_empty() {
        String::new()
    } else {
        format!(" at `{pointer}`")
    };
    format!(": a thing in the game, set in `{path}`{at}\n")
}

/// A demo (`demo:<id>`) or one of its moves (`demo:<id>/<move>`): what it is and where its pack
/// is on this machine. Demos stay out of games; their files are read or copied from the pack.
fn demo_entry(rest: &str) -> String {
    let (id, clip) = match rest.split_once('/') {
        Some((id, clip)) => (id, Some(clip)),
        None => (rest, None),
    };
    let Some(demo) = crate::demos::find(id) else {
        return format!(": demo `{id}` not found (removed from this machine)\n");
    };
    let dir = crate::demos::dir(id);
    let mut out = String::new();
    if let Some(clip) = clip {
        let _ = writeln!(
            out,
            ": the move `{clip}` of the demo character \"{}\" (`demo:{id}`; study only, not in the game)",
            demo.name
        );
        let Some(dir) = dir else {
            out.push_str("  built into Daichi; add the demo to the project to get its files\n");
            return out;
        };
        let character = dir.join("character");
        // The converter may rename a move; `import.json` maps the rig's name to its file.
        let file = read_json(&character.join("import.json"))
            .and_then(|n| n.get("moves")?.get(clip)?.as_str().map(str::to_owned))
            .unwrap_or_else(|| clip.to_owned());
        let path = character.join("moves").join(format!("{file}.move.json"));
        if path.is_file() {
            let _ = writeln!(out, "  move file `{}`", path.display());
        }
        let _ = writeln!(
            out,
            "  in the Spine skeleton `{}` as animation `{clip}`",
            dir.join("rig.json.gz").display()
        );
    } else {
        let _ = writeln!(
            out,
            ": demo character \"{}\" ({} moves; study only, not in the game): {}",
            demo.name, demo.stats.moves, demo.about
        );
        let Some(dir) = dir else {
            out.push_str("  built into Daichi; add the demo to the project to get its files\n");
            return out;
        };
        let _ = writeln!(
            out,
            "  pack `{}/`: {}",
            dir.display(),
            listing(&dir).join(", ")
        );
        let character = dir.join("character");
        if character.is_dir() {
            let _ = writeln!(
                out,
                "  as a Daichi character `{}/`: {}",
                character.display(),
                listing(&character).join(", ")
            );
        }
    }
    out
}

/// Something from Study, in a studied game's folder `.daichi/reference/<game>/` (and the folders
/// of the sources it made, its parts): the game (`study:<game>`), one section of its page
/// (`study:<game>/<area>`, `characters` included), one list of a section or one thing on it
/// (`study:<game>/<area>/<list>[/<n>]`: `game/verdicts/0`, `economy/blocks/2`, `loop/facts`), all
/// it didn't find (`study:<game>/gaps`), what the user picked to bring in (`study:<game>/bring`),
/// a character (`study:<game>/character/<name>`) or a decoded table (`study:<part>/table/<name>`).
/// What the study saved about it (`study/`), and where to read more.
fn study_entry(project: &Project, rest: &str) -> String {
    let (id, what) = rest.split_once('/').unwrap_or((rest, ""));
    let rel = format!(".daichi/reference/{id}");
    let dir = project.root().join(&rel);
    // An agent-made folder has no `source.json`; Study shows it all the same.
    let Some(source) =
        read_json(&dir.join("source.json")).or_else(|| dir.is_dir().then_some(Value::Null))
    else {
        return format!(": the studied game `{id}`, not found in `{rel}/` (deleted)\n");
    };
    let game = text(&source, "name").unwrap_or_else(|| id.to_owned());
    // The game's folder first, then its parts': the first that has a file wins.
    let mut dirs = vec![rel.clone()];
    dirs.extend(
        source
            .get("made")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|m| format!(".daichi/reference/{m}")),
    );
    let saved = |file: &str| {
        dirs.iter().find_map(|d| {
            let path = format!("{d}/study/{file}");
            read_json(&project.root().join(&path)).map(|v| (path, v))
        })
    };
    match what.split_once('/') {
        None if what.is_empty() => study_game(&dir, &rel, &game, &source, &saved),
        None if what == "gaps" => study_gaps(project, &game, &dirs),
        None if what == "bring" => {
            study_picks(&game, &rel, read_json(&dir.join("picks.json")).as_ref())
        }
        None => study_area(&game, what, saved(&format!("{what}.json"))),
        Some(("character", name)) => {
            study_character(&game, name, saved("characters.json").as_ref())
        }
        Some(("table", table)) => format!(
            ": the table `{table}` decoded from the studied game \"{game}\" (Study › See all › Tables), in `{rel}/index/tables.db` (SQLite; `daichi ref table {table} --source {id}`)\n"
        ),
        Some((area, list)) => study_piece(&game, area, list, saved(&format!("{area}.json"))),
    }
}

/// Most characters of a one-line summary (a studied game's section, in the game's entry).
const MAX_LINE: usize = 160;

/// Most things of one list a Study entry quotes; the rest are in its file.
const MAX_STUDY_LIST: usize = 6;

/// `s` cut to `max` characters, with `…` when cut.
fn clip(s: &str, max: usize) -> String {
    let mut cut: String = s.chars().take(max).collect();
    if cut.len() < s.len() {
        cut.push('…');
    }
    cut
}

/// One thing of a study's list, in a line: a fact's words and source, a drawing's kind and title
/// with what it holds, anything else as it was written.
fn study_line(list: &str, v: &Value) -> String {
    if let Some(s) = v.as_str() {
        return clip(s, MAX_EXCERPT);
    }
    if let Some(words) = text(v, "text") {
        let kind = text(v, "kind").map(|k| match k.as_str() {
            "good" => "does well".to_owned(),
            "bad" => "gets wrong".to_owned(),
            _ => k,
        });
        let cite = text(v, "cite").filter(|c| !c.is_empty());
        let notes: Vec<String> = [kind, text(v, "how"), cite].into_iter().flatten().collect();
        return if notes.is_empty() {
            clip(&words, MAX_EXCERPT)
        } else {
            format!("{} ({})", clip(&words, MAX_EXCERPT), notes.join("; "))
        };
    }
    if list == "blocks"
        && let Some(kind) = text(v, "type")
    {
        let title = text(v, "title")
            .map(|t| format!(" \"{t}\""))
            .unwrap_or_default();
        return format!("{kind}{title}: {}", clip(&v.to_string(), MAX_EXCERPT));
    }
    clip(&v.to_string(), MAX_EXCERPT)
}

/// One list of a studied game's section (`verdicts` of `game`, `blocks` of `economy`), or one
/// thing on it: what it says, and where it is in the file.
fn study_piece(game: &str, area: &str, list: &str, saved: Option<(String, Value)>) -> String {
    let (list, n) = match list.split_once('/') {
        Some((l, n)) => (l, n.parse::<usize>().ok()),
        None => (list, None),
    };
    let of = if area == "game" {
        format!("the studied game \"{game}\" (Study)")
    } else {
        format!("the {area} of the studied game \"{game}\" (Study)")
    };
    let Some((path, v)) = saved else {
        return format!(": the {list} of {of}, not studied yet\n");
    };
    // Drawings as the page shows them: one the page couldn't draw isn't counted.
    let items: Vec<Value> = if list == "blocks" {
        v.as_object()
            .map(|o| crate::blocks::blocks_of(o, &path, &mut Vec::new()))
            .unwrap_or_default()
            .iter()
            .filter_map(|b| serde_json::to_value(b).ok())
            .collect()
    } else {
        match v.get(list) {
            Some(Value::Array(items)) => items.clone(),
            // One value (`madeFor`): what it says.
            Some(one) if n.is_none() => {
                return format!(
                    ": the {list} of {of}, in `{path}`\n  {}\n",
                    study_line(list, one)
                );
            }
            _ => Vec::new(),
        }
    };
    if let Some(n) = n {
        let one = match list {
            "blocks" => "drawing",
            "facts" => "fact",
            "verdicts" => "verdict",
            "stats" => "number",
            "missing" => "thing not found yet",
            _ => list,
        };
        let Some(item) = items.get(n) else {
            return format!(
                ": {one} {} of {of}, in `{path}`: not there any more\n",
                n + 1
            );
        };
        return format!(
            ": {one} {} of {of}, in `{path}` (`{list}[{n}]`)\n  {}\n",
            n + 1,
            study_line(list, item)
        );
    }
    let mut out = format!(": the {list} of {of} ({}), in `{path}`\n", items.len());
    for item in items.iter().take(MAX_STUDY_LIST) {
        let _ = writeln!(out, "  - {}", study_line(list, item));
    }
    if items.len() > MAX_STUDY_LIST {
        let _ = writeln!(out, "  … {} more there", items.len() - MAX_STUDY_LIST);
    }
    out
}

/// Everything the study looked for in a game and didn't find, section by section.
fn study_gaps(project: &Project, game: &str, dirs: &[String]) -> String {
    let mut out = format!(
        ": what the study of \"{game}\" looked for and didn't find (Study › Not found yet)\n"
    );
    let mut seen = Vec::new();
    for d in dirs {
        let study = project.root().join(d).join("study");
        let mut files: Vec<_> = std::fs::read_dir(&study)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|e| e == "json"))
            .collect();
        files.sort();
        for file in files {
            let Some(area) = file.file_stem().and_then(|s| s.to_str()).map(str::to_owned) else {
                continue;
            };
            if seen.contains(&area) {
                continue;
            }
            let missing: Vec<String> = read_json(&file)
                .and_then(|v| v.get("missing").and_then(Value::as_array).cloned())
                .unwrap_or_default()
                .iter()
                .filter_map(|m| m.as_str().map(str::to_owned))
                .collect();
            if !missing.is_empty() {
                let _ = writeln!(
                    out,
                    "  {area} (`{d}/study/{area}.json`): {}",
                    missing.join("; ")
                );
            }
            seen.push(area);
        }
    }
    out
}

/// What the user picked to bring from a studied game into theirs, area by area.
fn study_picks(game: &str, rel: &str, picks: Option<&Value>) -> String {
    let picked: Vec<String> = picks
        .and_then(Value::as_object)
        .into_iter()
        .flatten()
        .filter_map(|(area, pick)| Some(format!("{area}: {}", pick.as_str()?)))
        .collect();
    let mut out = format!(
        ": what to bring from the studied game \"{game}\" into this game (Study › Bring to my game), in `{rel}/picks.json`\n"
    );
    if picked.is_empty() {
        out.push_str("  nothing picked yet\n");
    } else {
        let _ = writeln!(
            out,
            "  {} (copy: take its exact numbers and timings; idea: learn from it, make our own; skip: leave it out)",
            picked.join(", ")
        );
    }
    out
}

/// A string field of a JSON object.
fn text(v: &Value, key: &str) -> Option<String> {
    v.get(key).and_then(Value::as_str).map(str::to_owned)
}

/// A studied game: its folder, where it came from, its pitch and one line per section the study
/// wrote.
fn study_game(
    dir: &Path,
    rel: &str,
    game: &str,
    source: &Value,
    saved: &dyn Fn(&str) -> Option<(String, Value)>,
) -> String {
    let mut out = format!(
        ": the studied game \"{game}\" (Study), folder `{rel}/` — {}\n",
        listing(dir).join(", ")
    );
    let from: Vec<String> = [text(source, "origin"), text(source, "engine")]
        .into_iter()
        .flatten()
        .filter(|s| !s.is_empty())
        .collect();
    if !from.is_empty() {
        let _ = writeln!(out, "  from {}", from.join("; "));
    }
    if let Some(pitch) = saved("game.json").and_then(|(_, g)| text(&g, "pitch")) {
        let _ = writeln!(out, "  {}", clip(&pitch, MAX_EXCERPT));
    }
    for area in [
        "loop",
        "economy",
        "progression",
        "look",
        "ui",
        "feel",
        "audio",
        "story",
        "monetization",
    ] {
        if let Some(summary) = saved(&format!("{area}.json"))
            .and_then(|(_, a)| text(&a, "summary"))
            .filter(|s| !s.is_empty())
        {
            let _ = writeln!(out, "  {area}: {}", clip(&summary, MAX_LINE));
        }
    }
    let _ = writeln!(
        out,
        "  what the study saved, section by section: `{rel}/study/` (`daichi ref page {}`)",
        rel.rsplit('/').next().unwrap_or(rel)
    );
    out
}

/// One section of a studied game's page: its summary, each fact with its source, its drawings,
/// what wasn't found.
fn study_area(game: &str, what: &str, saved: Option<(String, Value)>) -> String {
    let Some((path, a)) = saved else {
        return format!(": the {what} of the studied game \"{game}\" (Study), not studied yet\n");
    };
    let mut out = format!(": the {what} of the studied game \"{game}\" (Study), in `{path}`\n");
    if let Some(summary) = text(&a, "summary").filter(|s| !s.is_empty()) {
        let _ = writeln!(out, "  {}", clip(&summary, MAX_EXCERPT));
    }
    let list = |k: &str| {
        a.get(k)
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
    };
    let facts = list("facts");
    for f in facts.iter().take(MAX_STUDY_LIST) {
        let _ = writeln!(out, "  - {}", study_line("facts", f));
    }
    if facts.len() > MAX_STUDY_LIST {
        let _ = writeln!(out, "  … {} more facts there", facts.len() - MAX_STUDY_LIST);
    }
    let drawn: Vec<String> = list("blocks")
        .iter()
        .filter_map(|b| {
            let kind = text(b, "type")?;
            Some(match text(b, "title") {
                Some(t) => format!("{kind} \"{t}\""),
                None => kind,
            })
        })
        .collect();
    if !drawn.is_empty() {
        let _ = writeln!(out, "  drawn as: {}", drawn.join(", "));
    }
    let missing: Vec<String> = list("missing")
        .iter()
        .filter_map(|m| m.as_str().map(str::to_owned))
        .collect();
    if !missing.is_empty() {
        let _ = writeln!(out, "  not found yet: {}", missing.join("; "));
    }
    out
}

/// A character of a studied game's roster.
fn study_character(game: &str, name: &str, saved: Option<&(String, Value)>) -> String {
    let found = saved.and_then(|(path, r)| {
        let c = r
            .get("characters")?
            .as_array()?
            .iter()
            .find(|c| text(c, "name").as_deref() == Some(name))?;
        Some((path, c))
    });
    let Some((path, c)) = found else {
        return format!(
            ": the character \"{name}\" of the studied game \"{game}\" (Study › Characters)\n"
        );
    };
    let mut out = format!(
        ": the character \"{name}\" of the studied game \"{game}\" (Study › Characters), in `{path}`\n"
    );
    let _ = writeln!(out, "  {}", clip(&c.to_string(), MAX_EXCERPT));
    out
}

/// Most characters of a request's full brief an entry quotes (the rest is a command away).
const MAX_BRIEF: usize = 300;

/// A task's request (`request:<task>/<n>`, a checklist line a tab makes): what it asks, when it
/// is done, its full brief and references, what was made for it, and how to read and tick it.
fn request_entry(project: &Project, rest: &str) -> Option<String> {
    let (task_id, n) = rest.split_once('/')?;
    let n: usize = n.parse().ok()?;
    let Ok(task) = crate::releases::load_task(project, task_id) else {
        return Some(format!(
            ": task `{task_id}` not found (deleted or not made yet)\n"
        ));
    };
    let Some(item) = n.checked_sub(1).and_then(|i| task.checklist.get(i)) else {
        return Some(format!(": item {n} of task `{task_id}` not found\n"));
    };
    let mut out = String::new();
    let tab = item
        .section
        .as_deref()
        .map(|s| format!(" ({s})"))
        .unwrap_or_default();
    let _ = writeln!(
        out,
        ": request `{task_id} {n}`{tab} of task \"{}\" `{}`: {}",
        task.title, task.path, item.text
    );
    if let Some(when) = item.done_when.as_deref().filter(|w| !w.is_empty()) {
        let _ = writeln!(out, "  done when: {when}");
    }
    if let Some(brief) = item.brief.as_deref() {
        let words = brief.split_whitespace().collect::<Vec<_>>().join(" ");
        let mut cut: String = words.chars().take(MAX_BRIEF).collect();
        if cut.len() < words.len() {
            cut.push('…');
        }
        let file = crate::releases::brief_path(Path::new(&task.path), n);
        let _ = writeln!(out, "  full request `{}`: {cut}", file.display());
    }
    if !item.references.is_empty() {
        let list: Vec<String> = item
            .references
            .iter()
            .map(|r| match r.note.as_deref() {
                Some(note) => format!("`{}` ({note})", r.at),
                None => format!("`{}`", r.at),
            })
            .collect();
        let _ = writeln!(out, "  references: {}", list.join(", "));
    }
    if item.done {
        let proof = item.evidence.as_deref().unwrap_or("no evidence");
        let _ = writeln!(out, "  done: {proof}");
    } else if !item.made.is_empty() {
        let made = &item.made;
        let wait = if item.approved {
            "approved"
        } else {
            "waiting for the user's approval"
        };
        let _ = writeln!(out, "  made so far: {} ({wait})", made.join(", "));
    }
    let _ = writeln!(
        out,
        "  all of it: `daichi task show {task_id} {n}`; when made: `daichi task tick {task_id} {n} --evidence \"<what you made>\"`"
    );
    Some(out)
}

/// The opening words of an item written as markdown (plans, art requests, docs, Direction).
fn excerpt(project: &Project, item: &Item) -> Option<String> {
    if !std::path::Path::new(&item.path)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("md"))
    {
        return None;
    }
    let text = std::fs::read_to_string(project.root().join(&item.path)).ok()?;
    let body = split_frontmatter(&text).1;
    let words: String = if item.kind == "request" {
        // Its whole checklist line.
        let at = usize::try_from(item.line?).ok()?.checked_sub(1)?;
        text.lines()
            .nth(at)?
            .trim()
            .trim_start_matches("- ")
            .to_owned()
    } else if item.kind == "feature" {
        // Its `### id · title` block, up to the next heading.
        let start = usize::try_from(item.line?).ok()?;
        text.lines()
            .skip(start)
            .take_while(|l| !l.starts_with('#'))
            .collect::<Vec<_>>()
            .join(" ")
    } else {
        body.lines()
            .filter(|l| !l.trim_start().starts_with('#'))
            .take(12)
            .collect::<Vec<_>>()
            .join(" ")
    };
    let words = words.split_whitespace().collect::<Vec<_>>().join(" ");
    if words.is_empty() {
        return None;
    }
    Some(clip(&words, MAX_EXCERPT))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dragged_parts_outfits_and_files_say_where_they_are() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let hero = project.meta_dir().join("characters").join("hero");
        std::fs::create_dir_all(hero.join("parts")).unwrap();
        std::fs::write(hero.join("parts").join("head.png"), b"x").unwrap();
        std::fs::write(
            hero.join("body.json"),
            r#"{ "pieces": [ { "name": "head", "image": "parts/head.png", "joint": "neck" } ],
                 "outfits": [ { "name": "knight", "looks": { "head": "parts/knight/head.png" } } ] }"#,
        )
        .unwrap();

        assert_eq!(
            split("Head\tpart:hero/head"),
            (Some("Head"), "part:hero/head")
        );
        assert_eq!(split("part:hero/head"), (None, "part:hero/head"));
        let part = studio_entry(&project, "part:hero/head").unwrap();
        assert!(
            part.contains("`.daichi/characters/hero/body.json`"),
            "{part}"
        );
        assert!(part.contains("image `.daichi/characters/hero/parts/head.png`; on joint neck"));
        let outfit = studio_entry(&project, "outfit:hero/knight").unwrap();
        assert!(outfit.contains("head → `.daichi/characters/hero/parts/knight/head.png`"));
        assert!(
            studio_entry(&project, "part:hero/tail")
                .unwrap()
                .contains("not found")
        );

        let actions = project.root().join(".daichi/actions/player");
        std::fs::create_dir_all(&actions).unwrap();
        std::fs::write(
            actions.join("give-coins.action.ts"),
            "export const name = \"Give coins\";\nexport const inputs = { amount: { type: \"number\", default: 1000 } };\nexport function run() {}\n",
        )
        .unwrap();
        let action = studio_entry(&project, "action:give-coins").unwrap();
        assert!(
            action.contains("\"Give coins\"")
                && action.contains("`.daichi/actions/player/give-coins.action.ts`")
                && action.contains("runs inside the running game")
                && action.contains("amount (number, default 1000)"),
            "{action}"
        );

        let folder = studio_entry(&project, "file:.daichi/characters/hero").unwrap();
        assert!(folder.contains("— body.json, parts/ (1)"), "{folder}");
        let details = studio_details(&project, "character", "hero");
        assert!(details.contains("folder `.daichi/characters/hero/`"));
        assert!(studio_entry(&project, "character:hero").is_none());

        let node = studio_entry(&project, "node:scenes/forest.scene.json#/nodes/2").unwrap();
        assert!(
            node.contains("`.daichi/content/scenes/forest.scene.json` at `/nodes/2`"),
            "{node}"
        );
        let own = studio_entry(&project, "node:/src/ui/shop.screen.json#/root").unwrap();
        assert!(
            own.contains("`src/ui/shop.screen.json` at `/root`"),
            "{own}"
        );
        let code = studio_entry(&project, "node:src/Fx.ts:205").unwrap();
        assert!(code.contains("made by code at `src/Fx.ts:205`"), "{code}");
    }

    #[test]
    fn a_dragged_game_file_says_what_it_is_and_what_uses_it() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        std::fs::create_dir_all(dir.path().join("public/assets/ui")).unwrap();
        std::fs::write(dir.path().join("public/assets/ui/gem.png"), b"x").unwrap();
        let ui = project.content_dir().join("ui");
        std::fs::create_dir_all(&ui).unwrap();
        std::fs::write(
            ui.join("shop.layout.json"),
            r#"{ "root": { "type": "image", "image": "ui/gem.png" } }"#,
        )
        .unwrap();
        let mut index = Index::open(&project).unwrap();
        index.rebuild().unwrap();
        let refs = vec!["Gem\tfile:public/assets/ui/gem.png".to_owned()];
        let text = describe(&project, &index, &refs).unwrap();
        assert!(
            text.contains("- @Gem: image `public/assets/ui/gem.png` (1 KB), used by ui:shop"),
            "{text}"
        );
    }

    #[test]
    fn dragged_study_items_say_what_was_learned_and_where() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let game = project.meta_dir().join("reference").join("rocks");
        std::fs::create_dir_all(game.join("study")).unwrap();
        std::fs::write(
            game.join("source.json"),
            r#"{ "name": "Rocks", "origin": "store" }"#,
        )
        .unwrap();
        std::fs::write(
            game.join("study/game.json"),
            r#"{ "pitch": "Hats for rocks.", "madeFor": "Kids who like hats",
                 "verdicts": [ { "kind": "good", "text": "Hats feel earned", "how": "seen in play", "cite": "shots/2.png" } ] }"#,
        )
        .unwrap();
        std::fs::write(
            game.join("study/economy.json"),
            r#"{ "summary": "Stars earned, gems bought.",
                 "facts": [ { "text": "Cheapest hat 200 stars", "cite": "TbHat" }, "Gems cost money" ],
                 "blocks": [ { "type": "flow", "title": "Stars", "sources": 3 },
                             { "type": "rows", "title": "Prices", "rows": [] } ],
                 "missing": ["Top hat time"] }"#,
        )
        .unwrap();
        std::fs::write(
            game.join("study/characters.json"),
            r#"{ "characters": [ { "name": "Pebble Boy", "tags": { "role": "player" } } ] }"#,
        )
        .unwrap();
        std::fs::write(game.join("picks.json"), r#"{ "economy": "copy" }"#).unwrap();

        let whole = studio_entry(&project, "study:rocks").unwrap();
        assert!(
            whole.contains("\"Rocks\"")
                && whole.contains("Hats for rocks.")
                && whole.contains("economy: Stars earned, gems bought.")
                && whole.contains("`.daichi/reference/rocks/study/`"),
            "{whole}"
        );
        let area = studio_entry(&project, "study:rocks/economy").unwrap();
        assert!(
            area.contains("- Cheapest hat 200 stars (TbHat)")
                && area.contains("- Gems cost money")
                && area.contains("drawn as: flow \"Stars\"")
                && area.contains("not found yet: Top hat time"),
            "{area}"
        );
        // One thing on the page: where it is in its file, and what it says.
        let verdict = studio_entry(&project, "study:rocks/game/verdicts/0").unwrap();
        assert!(
            verdict.contains("`.daichi/reference/rocks/study/game.json` (`verdicts[0]`)")
                && verdict.contains("Hats feel earned (does well; seen in play; shots/2.png)"),
            "{verdict}"
        );
        // Drawings count as the page shows them: the flow above can't be drawn.
        let drawing = studio_entry(&project, "study:rocks/economy/blocks/0").unwrap();
        assert!(
            drawing.contains("drawing 1 of the economy") && drawing.contains("rows \"Prices\""),
            "{drawing}"
        );
        let facts = studio_entry(&project, "study:rocks/economy/facts").unwrap();
        assert!(
            facts.contains("facts of the economy") && facts.contains("(2)"),
            "{facts}"
        );
        let gaps = studio_entry(&project, "study:rocks/gaps").unwrap();
        assert!(
            gaps.contains("economy (`.daichi/reference/rocks/study/economy.json`): Top hat time"),
            "{gaps}"
        );
        let bring = studio_entry(&project, "study:rocks/bring").unwrap();
        assert!(bring.contains("economy: copy"), "{bring}");
        let made_for = studio_entry(&project, "study:rocks/game/madeFor").unwrap();
        assert!(made_for.contains("  Kids who like hats"), "{made_for}");
        let pebble = studio_entry(&project, "study:rocks/character/Pebble Boy").unwrap();
        assert!(pebble.contains("\"role\":\"player\""), "{pebble}");
        let table = studio_entry(&project, "study:rocks/table/TbHat").unwrap();
        assert!(
            table.contains("`.daichi/reference/rocks/index/tables.db`"),
            "{table}"
        );
        assert!(
            studio_entry(&project, "study:gone")
                .unwrap()
                .contains("not found")
        );
    }

    #[test]
    fn refs_dropped_at_a_prompt_are_read_back() {
        assert_eq!(
            refs_in("see @study:rocks/character/Pebble%20Boy, and (@task:t3). mail a@b:c @nope"),
            vec!["study:rocks/character/Pebble Boy", "task:t3"]
        );
    }

    #[test]
    fn a_dragged_studio_work_says_what_it_is() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let gone = studio_entry(&project, "work:shots/a.png").unwrap();
        assert!(gone.contains("not found"), "{gone}");
    }

    #[test]
    fn a_spot_in_a_file_says_what_is_there() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        std::fs::write(
            dir.path().join("t.json"),
            r#"{ "steps": [ "a", { "id": "zip" } ] }"#,
        )
        .unwrap();
        std::fs::write(dir.path().join("a.ts"), "one\n  const speed = 3;\n").unwrap();
        let step = studio_entry(&project, "file:t.json#/steps/1").unwrap();
        assert!(step.contains(r#"{"id":"zip"}"#), "{step}");
        let line = studio_entry(&project, "file:a.ts#L2").unwrap();
        assert!(
            line.contains("line 2 of `a.ts`\n  const speed = 3;"),
            "{line}"
        );
        let gone = studio_entry(&project, "file:t.json#/steps/9").unwrap();
        assert!(gone.contains("not there any more"), "{gone}");
    }
}
