//! A rigged character as pictures, for a game whose engine can't play the rig: `<id>.sheet.json`
//! and beside it its pages, `<id>.png` (`<id>-2.png`… when one isn't enough). The tool draws every
//! move picture by picture (`runtime/tools/anim/export.ts`), here they are packed and written.
//! Like the baked rig ([`crate::game_rig`]) the file carries the fingerprint of its sources and is
//! made again when they change, with the options it was made with. An engine that wants a file of
//! its own makes it from this one (`sheet` in its `engine.json`).

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use daichi_project::content::{self, ContentKind};
use daichi_project::{Project, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use crate::anim_tool::{self, BakeFailure};
use crate::error::{Error, Result};
use crate::game_rig::{self, GameCopy, Writer};
use crate::rig::png::{self, Bitmap};

/// Pictures a second when nobody says.
const FPS: f64 = 24.0;
/// The largest side of a page: what every graphics card and phone can load.
const PAGE: u32 = 4096;
/// Clear pixels around each picture.
const GAP: u32 = 2;
/// How long an engine's own command may take.
const CONVERT: Duration = Duration::from_secs(60);
/// In the file: how to read a line of `frames`.
const FRAME: &str = "[page, x, y, width, height, left, top]: left and top are where the picture's top left corner goes, in pixels from the feet, y down";

/// What was asked for. Left out: as the last time.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Options {
    /// Pictures a second.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fps: Option<f64>,
    /// Size as a share of the painted one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scale: Option<f64>,
    /// Only these moves; `all` is every one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub moves: Option<Vec<String>>,
    /// Only these outfits beside the base; `all` is every one, `none` is only the base.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub outfits: Option<Vec<String>>,
    /// The folder in the game.
    #[serde(skip)]
    pub to: Option<String>,
}

/// What an export wrote.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Exported {
    /// Project-relative path of the `.sheet.json`.
    pub path: String,
    /// Its pages' sizes, and their bytes together.
    pub pages: Vec<[u32; 2]>,
    pub bytes: usize,
    pub scale: f64,
    /// The body's height at that scale.
    pub height: u32,
    /// Pictures on the pages.
    pub pictures: usize,
    pub moves: Vec<String>,
    pub outfits: Vec<String>,
    pub failed: Vec<BakeFailure>,
}

/// What the tool answers.
#[derive(Deserialize)]
struct Drawn {
    scale: f64,
    height: u32,
    frames: Vec<Frame>,
    moves: Map<String, Value>,
    outfits: Map<String, Value>,
    failed: Vec<BakeFailure>,
}

#[derive(Deserialize)]
struct Frame {
    size: [u32; 2],
    at: [i32; 2],
}

/// Made, but not in the game yet.
struct Draft {
    text: String,
    pages: Vec<(String, Vec<u8>)>,
    made: Exported,
}

/// Where the character's `.sheet.json` is, or goes.
#[must_use]
pub fn path(project: &Project, id: &str) -> PathBuf {
    let rel = crate::content_files::place(project, ContentKind::Sheet, id);
    project.root().join(rel)
}

/// Draws every move of a character and puts the pictures in the game.
pub fn export(project: &Project, id: &str, options: &Options) -> Result<Exported> {
    let guard = Writer::acquire(project, id)?;
    export_locked(&guard, options, || true)
}

/// Makes the game's pictures again when the character changed since. A game without them gets none.
pub fn export_if_needed(
    project: &Project,
    id: &str,
    current: impl Fn() -> bool,
) -> Result<Option<Exported>> {
    let guard = Writer::acquire(project, id)?;
    let active = || current() && path(project, id).is_file();
    if !active() || game_rig::compare(project, id, &path(project, id)) != Some(GameCopy::Behind) {
        return Ok(None);
    }
    export_locked(&guard, &Options::default(), active).map(Some)
}

pub(crate) fn export_locked(
    guard: &Writer<'_>,
    options: &Options,
    current: impl Fn() -> bool,
) -> Result<Exported> {
    let (project, id) = (guard.project, guard.id);
    let to = match &options.to {
        Some(folder) => {
            let file =
                fsutil::join_inside(project.root(), folder)?.join(format!("{id}.sheet.json"));
            let rel = project.relative(&file).unwrap_or_default();
            if content::classify(&rel).is_none() {
                return Err(Error::Invalid(format!(
                    "Daichi doesn't look for a game's files in {folder}: choose another folder"
                )));
            }
            Some(file)
        }
        None => None,
    };
    let made = anim_tool::from_sources(
        guard,
        current,
        || to.clone().unwrap_or_else(|| path(project, id)),
        |inputs, out, source| draw(project, id, inputs, out, source, options),
        |draft, out| publish(project, &path(project, id), draft, out),
    )?;
    convert(project, &project.root().join(&made.path))?;
    Ok(made)
}

/// The options with what the file at `was` was made with for the ones left out.
fn remembered(options: &Options, was: &Path) -> Options {
    let mut file: Value = fsutil::read_json(was).unwrap_or_default();
    let before: Options = serde_json::from_value(file["options"].take()).unwrap_or_default();
    let list = |now: &Option<Vec<String>>, before: Option<Vec<String>>| {
        now.clone().or(before).filter(|list| list != &["all"])
    };
    Options {
        fps: options.fps.or(before.fps).or(Some(FPS)),
        scale: options.scale.or(before.scale),
        moves: list(&options.moves, before.moves),
        outfits: list(&options.outfits, before.outfits),
        to: None,
    }
}

fn draw(
    project: &Project,
    id: &str,
    inputs: &Path,
    out: &Path,
    source: &str,
    options: &Options,
) -> Result<Draft> {
    let mut options = remembered(options, &path(project, id));
    let mut invalid = anim_tool::invalid_moves(project, inputs);
    let file = inputs.join("pictures.rgba");
    let mut extra = Map::new();
    extra.insert("out".into(), json!(file.to_string_lossy()));
    extra.insert("skip".into(), anim_tool::names(&invalid));
    extra.insert("options".into(), json!(options));
    let answer = anim_tool::call_in(inputs, id, "export", extra)?;
    let mut drawn: Drawn = serde_json::from_value(answer)
        .map_err(|e| Error::Invalid(format!("bad output from node: {e}")))?;
    drawn.failed.append(&mut invalid);
    options.scale = Some(drawn.scale);

    let pixels = std::fs::read(&file).map_err(|e| daichi_project::Error::io(&file, e))?;
    let (pictures, of_frame) = pictures(&drawn.frames, &pixels);
    let room = PAGE - 2 * GAP;
    if let Some(p) = pictures.iter().find(|p| p.width.max(p.height) > room) {
        return Err(Error::Invalid(format!(
            "a picture of {id} would be {} × {} pixels, larger than a page ({room}): choose a \
             smaller --scale",
            p.width, p.height
        )));
    }
    let packed = pack(&pictures);
    let mut pages = Vec::new();
    let mut listed = Vec::new();
    let mut spots = vec![(0, 0, 0); pictures.len()];
    for (n, page) in packed.iter().enumerate() {
        let name = match n {
            0 => format!("{id}.png"),
            _ => format!("{id}-{}.png", n + 1),
        };
        let [width, height] = page.size;
        listed.push(json!({ "image": name, "width": width, "height": height }));
        pages.push((name, png::encode(&paint(page, &pictures))?));
        for &(i, x, y) in &page.spots {
            spots[i] = (n, x, y);
        }
    }
    let frames: Vec<Value> = drawn
        .frames
        .iter()
        .zip(of_frame)
        .map(|(Frame { size, at }, picture)| {
            let (page, x, y) = spots[picture];
            json!([page, x, y, size[0], size[1], at[0], at[1]])
        })
        .collect();
    let made = Exported {
        path: project.relative(out).unwrap_or_default(),
        pages: packed.iter().map(|page| page.size).collect(),
        bytes: pages.iter().map(|(_, bytes)| bytes.len()).sum(),
        scale: drawn.scale,
        height: drawn.height,
        pictures: pictures.len(),
        moves: drawn.moves.keys().cloned().collect(),
        outfits: drawn.outfits.keys().cloned().collect(),
        failed: drawn.failed,
    };
    let text = lines(&json!({
        "id": id,
        "options": options,
        "height": drawn.height,
        "pages": listed,
        "frame": FRAME,
        "frames": frames,
        "moves": drawn.moves,
        "outfits": drawn.outfits,
    }));
    Ok(Draft {
        text: game_rig::stamp_source(project, id, &text, source),
        pages,
        made,
    })
}

/// The pictures in the tool's pixels, each once, and which of them every frame shows.
fn pictures(frames: &[Frame], pixels: &[u8]) -> (Vec<Bitmap>, Vec<usize>) {
    let mut known = HashMap::new();
    let mut pictures = Vec::new();
    let mut of_frame = Vec::with_capacity(frames.len());
    let mut rest = pixels;
    for Frame { size, .. } in frames {
        let [width, height] = *size;
        let data;
        (data, rest) = rest.split_at(width as usize * height as usize * 4);
        let picture = *known.entry((size, data)).or_insert_with(|| {
            pictures.push(Bitmap {
                width,
                height,
                data: data.to_vec(),
            });
            pictures.len() - 1
        });
        of_frame.push(picture);
    }
    (pictures, of_frame)
}

/// A page, as large as what is on it, and where its pictures are: number, x and y.
struct Page {
    size: [u32; 2],
    spots: Vec<(usize, u32, u32)>,
}

/// Packs the pictures in rows, the tallest first: a character's pictures are nearly as tall as each
/// other, so little is left between them.
fn pack(pictures: &[Bitmap]) -> Vec<Page> {
    let mut order: Vec<usize> = (0..pictures.len()).collect();
    order.sort_by_key(|&i| std::cmp::Reverse((pictures[i].height, pictures[i].width)));
    let mut rest = &order[..];
    let mut pages = Vec::new();
    while !rest.is_empty() {
        let widest = rest.iter().map(|&i| pictures[i].width).max().unwrap_or(0) + 2 * GAP;
        // All of it on the smallest page that holds it, else a full page.
        let page = (widest..=PAGE)
            .step_by(16)
            .map(|width| rows(pictures, rest, width))
            .filter(|page| page.spots.len() == rest.len())
            .min_by_key(|page| page.size[0] * page.size[1])
            .unwrap_or_else(|| rows(pictures, rest, PAGE));
        rest = &rest[page.spots.len()..];
        pages.push(page);
    }
    pages
}

/// As many of them as fit on one page of this width.
fn rows(pictures: &[Bitmap], order: &[usize], width: u32) -> Page {
    let (mut x, mut y, mut row) = (GAP, GAP, 0);
    let mut page = Page {
        size: [0, 0],
        spots: Vec::with_capacity(order.len()),
    };
    for &i in order {
        let p = &pictures[i];
        if x + p.width + GAP > width {
            (x, y) = (GAP, y + row + GAP);
            row = 0;
        }
        if y + p.height + GAP > PAGE {
            break;
        }
        page.spots.push((i, x, y));
        x += p.width + GAP;
        row = row.max(p.height);
        page.size = [page.size[0].max(x), y + row + GAP];
    }
    page
}

fn paint(page: &Page, pictures: &[Bitmap]) -> Bitmap {
    let mut out = Bitmap::blank(page.size[0], page.size[1]);
    let wide = page.size[0] as usize * 4;
    for &(i, x, y) in &page.spots {
        let line = pictures[i].width as usize * 4;
        for (row, from) in pictures[i].data.chunks_exact(line).enumerate() {
            let to = (y as usize + row) * wide + x as usize * 4;
            out.data[to..to + line].copy_from_slice(from);
        }
    }
    out
}

/// The file's text, for people and for git: a line for every page, frame, move and outfit.
fn lines(file: &Value) -> String {
    let block = |open: char, items: Vec<String>, close: char| {
        format!("{open}\n    {}\n  {close}", items.join(",\n    "))
    };
    let entry = |(key, value): (&String, &Value)| format!("{}: {value}", json!(key));
    let mut parts = Vec::new();
    for (key, value) in file.as_object().into_iter().flatten() {
        let value = match value {
            Value::Array(list) if !list.is_empty() => {
                block('[', list.iter().map(Value::to_string).collect(), ']')
            }
            Value::Object(map) if !map.is_empty() => {
                block('{', map.iter().map(entry).collect(), '}')
            }
            other => other.to_string(),
        };
        parts.push(format!("  {}: {value}", json!(key)));
    }
    format!("{{\n{}\n}}\n", parts.join(",\n"))
}

/// Puts it in the game, in place of what was made before (`was`).
fn publish(project: &Project, was: &Path, draft: Draft, out: &Path) -> Result<Exported> {
    let before = pages_of(was);
    let pages: Vec<PathBuf> = draft
        .pages
        .iter()
        .map(|(name, _)| out.with_file_name(name))
        .collect();
    if let Some(own) = pages.iter().find(|p| p.exists() && !before.contains(p)) {
        return Err(Error::Invalid(format!(
            "{} is there already and isn't Daichi's: rename it, or choose another folder with --to",
            project.relative(own).unwrap_or_default()
        )));
    }
    for ((_, bytes), page) in draft.pages.iter().zip(&pages) {
        fsutil::write_atomic(page, bytes)?;
    }
    fsutil::write_atomic(out, draft.text.as_bytes())?;
    if was == out {
        for gone in before.iter().filter(|p| !pages.contains(p)) {
            delete(gone)?;
        }
    } else {
        remove(project, was)?;
    }
    Ok(draft.made)
}

/// The pages of the `.sheet.json` at `file`, beside it; none when there is no such file.
fn pages_of(file: &Path) -> Vec<PathBuf> {
    let sheet: Value = fsutil::read_json(file).unwrap_or_default();
    let pages = sheet["pages"].as_array().into_iter().flatten();
    pages
        .filter_map(|page| Path::new(page["image"].as_str()?).file_name())
        .map(|name| file.with_file_name(name))
        .collect()
}

/// Takes a `.sheet.json` out of the game, with its pages and what the engine made of it.
pub(crate) fn remove(project: &Project, file: &Path) -> Result<()> {
    if !file.is_file() {
        return Ok(());
    }
    for page in pages_of(file) {
        delete(&page)?;
    }
    delete(file)?;
    convert(project, file)
}

fn delete(file: &Path) -> Result<()> {
    match std::fs::remove_file(file) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err(daichi_project::Error::io(file, e).into())
        }
        _ => Ok(()),
    }
}

/// Lets the engine make its own file from the `.sheet.json`, or take it away when that is gone.
fn convert(project: &Project, file: &Path) -> Result<()> {
    let Some(sheet) = &project.engine().sheet else {
        return Ok(());
    };
    crate::kit_copy::ensure(project)?;
    let rel = project.relative(file).unwrap_or_default();
    let cmd = sheet.cmd.replace("$FILE", &format!("\"{rel}\""));
    let step = crate::checks::gate::run_step(project, &cmd, CONVERT);
    if step.ok {
        Ok(())
    } else {
        Err(Error::Invalid(format!("`{cmd}` failed: {}", step.tail)))
    }
}
