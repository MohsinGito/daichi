//! Characters (doc 08): `.daichi/characters/<id>/character.json` describes a 2D (sprite sheet),
//! rigged (doc 19) or 3D (glTF) character, its clips and clip events. "Use in game" gives the game
//! a rigged one as a file of its own, `<id>.rig.json` ([`crate::game_rig`]), which its content
//! loader's character player plays, or as pictures, `<id>.sheet.json` ([`crate::anim_sheet`]), when
//! its engine has no such player; edits made in Daichi keep that copy in step. Sheets and models the
//! game loads itself.

use std::path::PathBuf;

use daichi_project::{Project, fsutil, schema};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use ts_rs::TS;

use crate::error::{Error, Result};
use crate::game_rig::{self, GameCopy, GameFiles};

/// One character as the Animation tab sees it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CharacterEntry {
    pub id: String,
    /// Project-relative `character.json`.
    pub path: String,
    /// Whether the game has it: an `<id>.rig.json` or `<id>.sheet.json` among its files.
    pub registered: bool,
    /// The game's copy, when registered.
    pub shipped_path: Option<String>,
    /// How a rigged character's copy in the game compares with its sources, when it has one.
    pub game_copy: Option<GameCopy>,
    /// The file's JSON (`null` when it can't be read).
    #[ts(type = "import(\"./serde_json/JsonValue\").JsonValue")]
    pub data: Value,
    /// Why the file is unreadable or invalid.
    pub error: Option<String>,
}

fn characters_dir(project: &Project) -> PathBuf {
    project.meta_dir().join("characters")
}

fn check_id(id: &str) -> Result<()> {
    if daichi_project::content::is_valid_id(id) {
        Ok(())
    } else {
        Err(Error::Invalid(format!(
            "{id:?} is not a valid character id"
        )))
    }
}

fn entry(project: &Project, id: &str) -> CharacterEntry {
    entry_in(project, &GameFiles::of(project), id)
}

fn entry_in(project: &Project, game: &GameFiles, id: &str) -> CharacterEntry {
    let file = characters_dir(project).join(id).join("character.json");
    let shipped = game.get(id).next();
    let (data, error) = match fsutil::read_json::<Value>(&file) {
        Ok(v) => {
            let issues = schema::validate("character", &v);
            let error = issues
                .first()
                .map(|i| format!("{} {}", i.pointer, i.message).trim().to_owned());
            (v, error)
        }
        Err(e) => (Value::Null, Some(e.to_string())),
    };
    let game_copy = if is_rig(&data) {
        copy_in(project, game, id)
    } else {
        None
    };
    CharacterEntry {
        id: id.to_owned(),
        path: project.relative(&file).unwrap_or_default(),
        registered: shipped.is_some(),
        shipped_path: shipped.and_then(|file| project.relative(file)),
        game_copy,
        data,
        error,
    }
}

/// Every character, by id.
#[must_use]
pub fn list(project: &Project) -> Vec<CharacterEntry> {
    let mut ids: Vec<String> = std::fs::read_dir(characters_dir(project))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().join("character.json").is_file())
        .filter_map(|e| e.file_name().to_str().map(str::to_owned))
        .collect();
    ids.sort();
    let game = GameFiles::of(project);
    ids.iter().map(|id| entry_in(project, &game, id)).collect()
}

/// Whether the game has it.
#[must_use]
pub fn is_registered(project: &Project, id: &str) -> bool {
    GameFiles::of(project).get(id).next().is_some()
}

/// How a registered rig's copy in the game compares with its sources (`None` when it has none).
#[must_use]
pub fn game_copy(project: &Project, id: &str) -> Option<GameCopy> {
    copy_in(project, &GameFiles::of(project), id)
}

/// Behind as soon as one of its files is.
fn copy_in(project: &Project, game: &GameFiles, id: &str) -> Option<GameCopy> {
    game.get(id)
        .filter_map(|file| game_rig::compare(project, id, file))
        .max()
}

fn validate(data: &Value) -> Result<()> {
    if let Some(issue) = schema::validate("character", data).first() {
        return Err(Error::Invalid(format!(
            "character.json{}: {}",
            if issue.pointer.is_empty() { "" } else { " " },
            format!("{} {}", issue.pointer, issue.message).trim()
        )));
    }
    Ok(())
}

/// Saves a character (schema-checked).
pub fn save(project: &Project, id: &str, data: &Value) -> Result<CharacterEntry> {
    check_id(id)?;
    let mut data = data.clone();
    if let Some(o) = data.as_object_mut() {
        o.insert("id".to_owned(), Value::String(id.to_owned()));
    }
    validate(&data)?;
    let file = characters_dir(project).join(id).join("character.json");
    fsutil::write_atomic(&file, fsutil::format_json(&data).as_bytes())?;
    Ok(entry(project, id))
}

/// "Use in game": solves every move and gives the game the file its character player plays, with the
/// art packed (doc 19, A5), or pictures of them when its engine has no such player.
pub fn register(project: &Project, id: &str) -> Result<CharacterEntry> {
    let guard = game_rig::Writer::acquire(project, id)?;
    let current = entry(project, id);
    if current.data.is_null() {
        return Err(Error::NotFound(format!("character {id}")));
    }
    validate(&current.data)?;
    if crate::demos::demo_of(&current.data).is_some()
        || current.data.get("dim").and_then(Value::as_str) == Some("rig-import")
    {
        return Err(Error::Invalid(format!(
            "{id} is a demo character: it shows what Daichi's animation can do and stays out of \
             games. Make your own character to use in game."
        )));
    }
    if !is_rig(&current.data) {
        return Err(Error::Invalid(format!(
            "{id} is a sprite sheet or 3D character: the game uses its own files for those (load \
             the sheet or model in the game's code). Only rigged characters get a game copy from \
             Daichi."
        )));
    }
    if game_rig::plays(project.engine()) {
        crate::anim_tool::bake_locked(&guard, || true)?;
    } else {
        crate::anim_sheet::export_locked(&guard, &crate::anim_sheet::Options::default(), || true)?;
    }
    Ok(entry(project, id))
}

fn is_rig(data: &Value) -> bool {
    data.get("dim").and_then(Value::as_str) == Some("rig")
}

/// Takes it out of the game (actors that use it become missing refs).
pub fn unregister(project: &Project, id: &str) -> Result<CharacterEntry> {
    let guard = game_rig::Writer::acquire(project, id)?;
    unregister_locked(&guard)
}

fn unregister_locked(guard: &game_rig::Writer<'_>) -> Result<CharacterEntry> {
    let (project, id) = (guard.project, guard.id);
    let copy = game_rig::path(project, id);
    if copy.is_file() {
        std::fs::remove_file(&copy).map_err(|e| daichi_project::Error::io(&copy, e))?;
    }
    crate::anim_sheet::remove(project, &crate::anim_sheet::path(project, id))?;
    Ok(entry(project, id))
}

/// Deletes a character: the game's copy (when registered) and its `.daichi/characters/<id>/`
/// folder (body, moves, parts). Actors that use it become missing refs.
pub fn delete(project: &Project, id: &str) -> Result<()> {
    let guard = game_rig::Writer::acquire(project, id)?;
    let dir = characters_dir(project).join(id);
    if !dir.join("character.json").is_file() {
        return Err(Error::NotFound(format!("character {id}")));
    }
    unregister_locked(&guard)?;
    std::fs::remove_dir_all(&dir).map_err(|e| daichi_project::Error::io(&dir, e))?;
    let _ = std::fs::remove_dir_all(crate::anim_tool::render_dir(project, id));
    crate::git_ignore::sync(project);
    Ok(())
}

/// Removes renders (`.daichi/local/anim/<id>/`) of characters that no longer exist, and films
/// (`rig/film/`: a move's frames, mp4 and gif) made more than a day ago: `daichi rig film` makes
/// them again.
pub fn tidy_renders(project: &Project) {
    for entry in std::fs::read_dir(characters_dir(project))
        .into_iter()
        .flatten()
        .flatten()
    {
        crate::sessions::drop_old_work(&entry.path().join("rig").join("film"));
    }
    let renders = project.local_dir().join("anim");
    for entry in std::fs::read_dir(&renders).into_iter().flatten().flatten() {
        let path = entry.path();
        let id = entry.file_name();
        if path.is_dir()
            && !characters_dir(project)
                .join(&id)
                .join("character.json")
                .is_file()
        {
            tracing::info!(id = ?id, "removing renders of a deleted character");
            let _ = std::fs::remove_dir_all(&path);
        }
    }
}

/// Whether a content file plays `clip` of `character` somewhere (a node with
/// `"character": "<id>", "clip": "<clip>"`).
#[must_use]
pub fn plays_clip(json: &Value, character: &str, clip: &str) -> bool {
    match json {
        Value::Object(o) => {
            (o.get("character").and_then(Value::as_str) == Some(character)
                && o.get("clip").and_then(Value::as_str) == Some(clip))
                || o.values().any(|v| plays_clip(v, character, clip))
        }
        Value::Array(a) => a.iter().any(|v| plays_clip(v, character, clip)),
        _ => false,
    }
}

/// A new character with the standard clip names, ready for the dock or the editor.
pub fn create(project: &Project, id: &str, dim: &str, source: &str) -> Result<CharacterEntry> {
    check_id(id)?;
    if dim == "rig" {
        // Rigged characters start from a body template (doc 19); `source` is always body.json.
        return crate::anim::create(project, id, "humanoid", None, None);
    }
    if characters_dir(project).join(id).exists() {
        return Err(Error::Invalid(format!("character {id} already exists")));
    }
    let mut data = Map::new();
    data.insert("id".into(), json!(id));
    data.insert("dim".into(), json!(dim));
    data.insert("source".into(), json!(source));
    if dim == "3d" {
        data.insert("scale".into(), json!(1));
        data.insert("forward".into(), json!("+z"));
        data.insert("clips".into(), json!([]));
    } else {
        data.insert("frame".into(), json!({ "w": 64, "h": 64 }));
        data.insert("fps".into(), json!(12));
        data.insert(
            "clips".into(),
            json!([{ "name": "idle", "frames": [0, 0], "loop": true, "speed": 1 }]),
        );
    }
    save(project, id, &Value::Object(data))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_save_and_delete() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let wren = create(&project, "wren", "2d", "chars/wren.png").unwrap();
        assert!(!wren.registered);
        assert!(wren.error.is_none(), "{:?}", wren.error);

        let mut data = wren.data.clone();
        data["notes"] = json!("hand-drawn, 12 fps");
        data["clips"][0]["events"] = json!([{ "frame": 0, "moment": "wren.blink" }]);
        let saved = save(&project, "wren", &data).unwrap();
        assert_eq!(saved.data["notes"], "hand-drawn, 12 fps");

        // The game loads its own sheets.
        assert!(register(&project, "wren").is_err());

        // Invalid data is refused.
        data["dim"] = json!("4d");
        assert!(save(&project, "wren", &data).is_err());
        assert_eq!(list(&project).len(), 1);

        delete(&project, "wren").unwrap();
        assert!(!characters_dir(&project).join("wren").exists());
        assert_eq!(list(&project).len(), 0);
        assert!(delete(&project, "wren").is_err());
    }
}
