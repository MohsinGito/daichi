//! What Daichi reads in a Phaser game's code: every way an object is made and a value is set, and
//! what a hand edit writes there; every name of a picture, a sound and a scene; the words shown.
//! The answers are written down beside the code in `fixtures/phaser`. After a change that means to
//! change them: `WRITE=1 cargo test -p daichi-index --test phaser`.

use std::fmt::Write as _;
use std::path::Path;
use std::sync::Arc;

use daichi_index::sites::{self, Change, ValueKind};
use daichi_index::{Index, Lang};
use daichi_project::EnginePack;
use serde_json::{Value, json};

fn here() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/phaser")
}

fn same_as(file: &str, now: &str) {
    let path = here().join(file);
    if std::env::var_os("WRITE").is_some() {
        std::fs::write(&path, now).unwrap();
        return;
    }
    let known = std::fs::read_to_string(&path).unwrap_or_default();
    for (i, (was, is)) in known.lines().zip(now.lines()).enumerate() {
        assert_eq!(was, is, "{file}:{}", i + 1);
    }
    assert_eq!(known.lines().count(), now.lines().count(), "{file}");
}

/// What an edit changed: `77 at 12:20` for a value written there, `+ .setAngle(77)` for what it added.
fn changed(was: &str, is: &str) -> String {
    let part = |c: char| c.is_alphanumeric() || "_.#-".contains(c);
    let same = was
        .bytes()
        .zip(is.bytes())
        .take_while(|(a, b)| a == b)
        .count();
    let tail = was[same..]
        .bytes()
        .rev()
        .zip(is[same..].bytes().rev())
        .take_while(|(a, b)| a == b)
        .count();
    if tail == was.len() - same {
        return format!("+ {}", &is[same..is.len() - tail]);
    }
    let start = is[..same].trim_end_matches(part).len();
    let end = is.len() - is[is.len() - tail..].trim_start_matches(part).len();
    let row = was[..start].matches('\n').count() + 1;
    let col = start - was[..start].rfind('\n').map_or(0, |i| i + 1) + 1;
    format!("-> {} at {row}:{col}", &is[start..end])
}

/// The values the app shows for an object of a type.
fn props_of(kind: &str) -> Vec<&'static str> {
    let place = [
        "x", "y", "angle", "scaleX", "scaleY", "alpha", "depth", "visible",
    ];
    let own: &[&str] = match kind {
        "Image" | "Sprite" => &[
            "originX", "originY", "flipX", "flipY", "tint", "texture", "frame",
        ],
        "Text" => &[
            "originX",
            "originY",
            "flipX",
            "flipY",
            "text",
            "fontSize",
            "fontFamily",
            "color",
        ],
        "BitmapText" => &[
            "originX", "originY", "flipX", "flipY", "tint", "font", "text", "fontSize",
        ],
        "NineSlice" => &["originX", "originY", "texture", "frame", "width", "height"],
        "TileSprite" => &[
            "originX",
            "originY",
            "flipX",
            "flipY",
            "tint",
            "width",
            "height",
            "texture",
            "frame",
            "tilePositionX",
            "tilePositionY",
        ],
        "Rectangle" | "Ellipse" => &[
            "originX",
            "originY",
            "width",
            "height",
            "fillColor",
            "fillAlpha",
        ],
        "Arc" => &["originX", "originY", "radius", "fillColor", "fillAlpha"],
        _ => &[],
    };
    let mut all: Vec<&str> = place.iter().chain(own).copied().collect();
    all.sort_unstable();
    all
}

#[test]
fn objects_and_what_an_edit_writes() {
    let rules = EnginePack::known("phaser").unwrap().rules.clone();
    let src = std::fs::read_to_string(here().join("objects.ts")).unwrap();
    let mut out = String::new();
    for (i, line) in src.lines().enumerate() {
        let Some((code, kind)) = line.split_once("; // ") else {
            continue;
        };
        let at = u32::try_from(i + 1).unwrap();
        // Where the game says it was made: the name of the call that made it.
        let col = ["existing(", "new ", "add.", "make."]
            .iter()
            .find_map(|n| code.find(n))
            .unwrap();
        let col = u32::try_from(col + 1).unwrap();
        writeln!(out, "{}", line.trim()).unwrap();
        let Some(info) = sites::describe_site(&rules, Lang::TypeScript, &src, at, col) else {
            writeln!(out, "  not a line Daichi can edit\n").unwrap();
            continue;
        };
        let mut missing = String::new();
        for prop in props_of(kind) {
            let Some(v) = info.props.get(prop) else {
                write!(missing, " {prop} not found;").unwrap();
                continue;
            };
            let to = match (prop, &v.value) {
                (_, Some(Value::Bool(b))) => json!(!b),
                (_, Some(Value::Number(_))) => json!(77),
                (_, Some(_)) => json!("other"),
                ("visible" | "flipX" | "flipY", _) => json!(true),
                ("texture" | "frame" | "text" | "font" | "fontFamily" | "color", _) => {
                    json!("other")
                }
                _ => json!(77),
            };
            let change = Change {
                prop: prop.to_owned(),
                value: to,
            };
            let done = sites::edit(
                &rules,
                Lang::TypeScript,
                &src,
                at,
                col,
                &[change],
                &sites::Values::new(),
            )
            .unwrap();
            let wrote = done.refused.first().map_or_else(
                || changed(&src, &done.text),
                |(_, why)| format!("refused: {why}"),
            );
            if v.kind == ValueKind::Absent {
                write!(missing, " {prop} {wrote};").unwrap();
                continue;
            }
            let shared = if v.shared { ", shared" } else { "" };
            writeln!(out, "  {prop}: {} ({:?}{shared}) {wrote}", v.text, v.kind).unwrap();
        }
        if !missing.is_empty() {
            writeln!(out, "  not set:{missing}").unwrap();
        }
        out.push('\n');
    }
    same_as("objects.txt", &out);
}

fn game(engine: &str, files: &[(&str, &str)]) -> (tempfile::TempDir, Index) {
    let game = tempfile::tempdir().unwrap();
    for (name, text) in files {
        std::fs::write(game.path().join(name), text).unwrap();
    }
    let db = game.path().join(".daichi/local/index.db");
    let engine = Arc::new(EnginePack::load(game.path(), Some(engine)));
    let mut index = Index::open_at(game.path(), &db, engine).unwrap();
    index.refresh().unwrap();
    (game, index)
}

const NAMES: &str = include_str!("fixtures/phaser/names.ts");
const BASE: &str = include_str!("fixtures/phaser/base-level.ts");

#[test]
fn names_and_words() {
    let (_game, index) = game("phaser", &[("names.ts", NAMES), ("base-level.ts", BASE)]);
    let mut out = String::from("made\n");
    for i in index.items(&["texture", "sound", "scene"]).unwrap() {
        writeln!(
            out,
            "  {} {}:{}",
            i.item.r#ref,
            i.item.path,
            i.item.line.unwrap()
        )
        .unwrap();
    }
    out.push_str("used\n");
    for r in index.refs_in("names.ts", None).unwrap() {
        writeln!(out, "  {} {}", r.to_ref, r.line.unwrap()).unwrap();
    }
    out.push_str("used and not made\n");
    for r in index.missing_keys().unwrap() {
        writeln!(out, "  {} {}", r.to_ref, r.line.unwrap()).unwrap();
    }
    out.push_str("words and colours\n");
    for h in index.hardcoded().unwrap() {
        writeln!(out, "  {} {:?} {}", h.line, h.kind, h.text).unwrap();
    }
    same_as("names.txt", &out);
}

/// `class Shop extends BaseLevel`: a scene while `BaseLevel`, in a file of its own, extends one.
#[test]
fn a_scene_by_way_of_a_class_in_another_file() {
    let (game, mut index) = game("phaser", &[("names.ts", NAMES)]);
    let shop = |index: &Index| index.item("scene:Shop").unwrap().is_some();
    assert!(!shop(&index));
    let base = game.path().join("base-level.js");
    std::fs::write(&base, BASE.replace("key: string", "key")).unwrap();
    index.refresh().unwrap();
    assert!(shop(&index));
    std::fs::write(
        &base,
        BASE.replace("Phaser.Scene", "Phaser.Events.EventEmitter"),
    )
    .unwrap();
    index.refresh_paths(&["base-level.js".to_owned()]).unwrap();
    assert!(!shop(&index) && index.item("scene:Hud").unwrap().is_some());
}

/// Without lines about it, nothing is read into an engine's code and nothing is missed in it.
#[test]
fn another_engines_code_is_left_alone() {
    let feel = r#"{ "layers": [{ "type": "sound", "sound": "boom" }] }"#;
    let (_game, index) = game("anything", &[("names.ts", NAMES), ("hit.feel.json", feel)]);
    let made = index.items(&["texture", "sound", "scene"]).unwrap().len();
    let missed = index.missing_keys().unwrap().len() + index.missing().unwrap().missing.len();
    assert_eq!((made, missed), (0, 0));
    assert!(!index.sees("sound").unwrap());
    // The runtime's own sound part is Daichi's, whatever the engine.
    let played = index.uses("sound:jump").unwrap();
    assert_eq!(played.len(), 1);
    // The same feel in a Phaser game, where Daichi sees what is loaded.
    let (_game, index) = self::game("phaser", &[("hit.feel.json", feel)]);
    assert_eq!(index.missing().unwrap().missing[0].r#ref, "sound:boom");
}
