//! The game's copy of a rigged character (doc 19, doc 29). Its sources stay in Daichi's folder
//! (`.daichi/characters/<id>/`: body, moves, parts); the bake writes one file the game plays,
//! `<id>.rig.json`, wherever the game keeps it already, else in [`GAME_DIR`] of its page's folder.
//!
//! The file names its sources and carries their fingerprint (`"daichi": { "from", "source" }`),
//! so Daichi can tell a copy that is current from one behind its sources. The file is Daichi's
//! output: every change to the sources bakes it again, so a change made in the file itself is
//! lost at the next save. Size and the like belong in the sources (`atlasScale` in
//! `character.json`).

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use daichi_project::content::ContentKind;
use daichi_project::{EnginePack, Project};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use ts_rs::TS;

/// Where a game gets a character it doesn't have yet.
pub const GAME_DIR: &str = "src/characters";
/// The sources a bake reads, in the character's folder. Renders and films stay out: they don't
/// change what the game plays.
const SOURCES: [&str; 3] = ["mixes.json", "moves", "parts"];

/// How the game's copy compares with the character's sources.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum GameCopy {
    /// Made from the sources as they are.
    Current,
    /// The sources changed since; the next bake brings it up to date.
    Behind,
}

fn hex(digest: &[u8]) -> String {
    use std::fmt::Write as _;
    digest[..8].iter().fold(String::new(), |mut s, b| {
        let _ = write!(s, "{b:02x}");
        s
    })
}

fn character_dir(project: &Project, id: &str) -> PathBuf {
    project.meta_dir().join("characters").join(id)
}

/// The game's rig files by character id (absolute paths).
#[must_use]
pub fn game_files(project: &Project) -> BTreeMap<String, PathBuf> {
    GameFiles::of(project).rigs
}

/// What the game has of its characters, by id (absolute paths): the rigs its player plays, and
/// the pictures it shows without one ([`crate::anim_sheet`]).
#[derive(Debug)]
pub struct GameFiles {
    rigs: BTreeMap<String, PathBuf>,
    sheets: BTreeMap<String, PathBuf>,
}

impl GameFiles {
    #[must_use]
    pub fn of(project: &Project) -> Self {
        let files = crate::content_files::files(project);
        let of_kind = |kind| {
            crate::content_files::list_in(&files, kind)
                .into_iter()
                .map(|(id, rel)| (id, project.root().join(rel)))
                .collect()
        };
        Self {
            rigs: of_kind(ContentKind::Rig),
            sheets: of_kind(ContentKind::Sheet),
        }
    }

    /// One character's files, the rig first.
    pub fn get(&self, id: &str) -> impl Iterator<Item = &PathBuf> + use<'_> {
        self.rigs.get(id).into_iter().chain(self.sheets.get(id))
    }
}

/// Where the game's copy of `id` is, or goes.
#[must_use]
pub fn path(project: &Project, id: &str) -> PathBuf {
    game_files(project).remove(id).unwrap_or_else(|| {
        project
            .page_dir()
            .join(GAME_DIR)
            .join(format!("{id}.rig.json"))
    })
}

/// Whether the engine's part of the content loader plays rigs. The others show pictures.
#[must_use]
pub fn plays(engine: &EnginePack) -> bool {
    crate::loader::parts_for(engine).any(|p| p.id == "characters")
}

/// Publication and removal share a stable per-character lock across GUI and CLI processes.
/// Never unlink the lock file: two waiters could then lock different inodes. Closing the
/// descriptor (including on process exit) releases ownership.
pub(crate) struct Writer<'a> {
    pub project: &'a Project,
    pub id: &'a str,
    _file: std::fs::File,
}

impl<'a> Writer<'a> {
    pub fn acquire(project: &'a Project, id: &'a str) -> crate::error::Result<Self> {
        use std::time::{Duration, Instant};
        if !daichi_project::content::is_valid_id(id) {
            return Err(crate::error::Error::Invalid(format!(
                "{id:?} is not a valid character id"
            )));
        }
        let dir = project.local_dir().join("rig-locks");
        std::fs::create_dir_all(&dir).map_err(|e| daichi_project::Error::io(&dir, e))?;
        let path = dir.join(format!("rig-{id}.lock"));
        let until = Instant::now() + Duration::from_secs(180);
        loop {
            match try_lock(&path) {
                Ok(file) => {
                    return Ok(Self {
                        project,
                        id,
                        _file: file,
                    });
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    if Instant::now() >= until {
                        return Err(crate::error::Error::Invalid(format!(
                            "Timed out waiting for another build of {id}. Retry after it finishes."
                        )));
                    }
                    std::thread::sleep(Duration::from_millis(40));
                }
                Err(e) => return Err(daichi_project::Error::io(&path, e).into()),
            }
        }
    }
}

fn try_lock(path: &Path) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    options.read(true).write(true).create(true).truncate(false);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.share_mode(0).open(path).map_err(|e| {
            if e.raw_os_error() == Some(32) {
                // ERROR_SHARING_VIOLATION
                std::io::ErrorKind::WouldBlock.into()
            } else {
                e
            }
        })
    }
    #[cfg(unix)]
    {
        let file = options.open(path)?;
        rustix::fs::flock(&file, rustix::fs::FlockOperation::NonBlockingLockExclusive)?;
        Ok(file)
    }
    #[cfg(not(any(unix, windows)))]
    Err(std::io::ErrorKind::Unsupported.into())
}

/// The fingerprint of what a bake reads. A failed read cannot match an existing stamp.
#[must_use]
pub fn source_fingerprint(project: &Project, id: &str) -> String {
    fingerprint(&character_dir(project, id), None).unwrap_or_default()
}

/// Only read image references. Mesh weights in a large body can be millions of numbers.
/// Match bodyImages in runtime/src/rig/body.ts, including masks outside parts/.
#[derive(Default, Deserialize)]
#[serde(default)]
struct BodyImages {
    pieces: Vec<ImageRefs>,
    outfits: Vec<ImageRefs>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct ImageRefs {
    image: Option<String>,
    tint: Option<String>,
    looks: BTreeMap<String, String>,
    masks: BTreeMap<String, String>,
}

fn additional_images(dir: &Path, bytes: &[u8]) -> Vec<PathBuf> {
    let Ok(body) = serde_json::from_slice::<BodyImages>(bytes) else {
        return Vec::new();
    };
    let pieces = body.pieces.into_iter().flat_map(|p| {
        p.image
            .into_iter()
            .chain(p.tint)
            .chain(p.looks.into_values())
    });
    let outfits = body.outfits.into_iter().flat_map(|o| {
        o.masks
            .into_values()
            .chain(o.looks.into_values().filter(|name| name.contains('/')))
    });
    pieces
        .chain(outfits)
        .filter(|name| !name.contains(".."))
        .filter_map(|name| daichi_project::fsutil::join_inside(dir, &name).ok())
        .filter(|path| !path.starts_with(dir.join("parts")) && path.is_file())
        .collect()
}

/// Capture exactly the bytes being hashed. A file that changes and then changes back
/// during packing cannot mix two revisions in the same rig. Never hard-link live inputs.
pub(crate) fn fingerprint(dir: &Path, snapshot: Option<&Path>) -> crate::error::Result<String> {
    let mut files = vec![dir.join("body.json")];
    for name in SOURCES {
        let path = dir.join(name);
        if path
            .try_exists()
            .map_err(|e| daichi_project::Error::io(&path, e))?
        {
            collect(&path, &mut files, &mut Vec::new())?;
        }
    }
    let body_path = dir.join("body.json");
    let body = std::fs::read(&body_path).map_err(|e| daichi_project::Error::io(&body_path, e))?;
    files.extend(additional_images(dir, &body));
    files.sort();
    files.dedup();
    let mut hash = Sha256::new();
    for file in files {
        let rel = file.strip_prefix(dir).expect("source under character");
        let bytes = if file == body_path {
            std::borrow::Cow::Borrowed(&body[..])
        } else {
            std::borrow::Cow::Owned(
                std::fs::read(&file).map_err(|e| daichi_project::Error::io(&file, e))?,
            )
        };
        hash.update(rel.to_string_lossy().replace('\\', "/").as_bytes());
        hash.update([0]);
        hash.update(&bytes);
        hash.update([0]);
        if let Some(dest) = snapshot {
            let copy = dest.join(rel);
            std::fs::create_dir_all(copy.parent().expect("snapshot parent"))
                .and_then(|()| std::fs::write(&copy, &bytes))
                .map_err(|e| daichi_project::Error::io(&copy, e))?;
        }
    }
    let config = dir.join("character.json");
    if config
        .try_exists()
        .map_err(|e| daichi_project::Error::io(&config, e))?
    {
        let bytes = std::fs::read(&config).map_err(|e| daichi_project::Error::io(&config, e))?;
        if let Some(dest) = snapshot {
            std::fs::write(dest.join("character.json"), &bytes)
                .map_err(|e| daichi_project::Error::io(dest, e))?;
        }
        if let Some(scale) = serde_json::from_slice::<serde_json::Value>(&bytes)
            .ok()
            .and_then(|v| v.get("atlasScale").cloned())
        {
            hash.update(format!("atlasScale={scale}").as_bytes());
        }
    }
    Ok(hex(&hash.finalize()))
}

fn collect(
    path: &Path,
    out: &mut Vec<PathBuf>,
    parents: &mut Vec<PathBuf>,
) -> crate::error::Result<()> {
    if path.is_file() {
        if !path.to_string_lossy().ends_with(".daichi-tmp") {
            out.push(path.to_owned());
        }
        return Ok(());
    }
    // Games can share a directory of parts through a symlink. Preserve the logical
    // paths in the snapshot, but reject links back to an ancestor.
    let io = |e| daichi_project::Error::io(path, e);
    let target = path.canonicalize().map_err(io)?;
    if parents.contains(&target) {
        return Err(crate::error::Error::Invalid(format!(
            "Directory loop in character sources at {}",
            path.display()
        )));
    }
    parents.push(target);
    for entry in std::fs::read_dir(path).map_err(io)? {
        collect(&entry.map_err(io)?.path(), out, parents)?;
    }
    parents.pop();
    Ok(())
}

/// Puts the stamp at the head of a freshly baked rig's text: where its sources are and their
/// fingerprint. The player reads only the fields it knows, so the stamp ships harmlessly.
#[must_use]
pub fn stamp(project: &Project, id: &str, text: &str) -> String {
    stamp_source(project, id, text, &source_fingerprint(project, id))
}

pub(crate) fn stamp_source(project: &Project, id: &str, text: &str, source: &str) -> String {
    let from = project
        .relative(&character_dir(project, id))
        .unwrap_or_else(|| format!(".daichi/characters/{id}"));
    let head = serde_json::json!({
        "from": from,
        "source": source,
        "note": "Made by Daichi from the character's sources; edit the character in Daichi's Animation tab.",
    });
    let rest = text.trim_start().strip_prefix('{').unwrap_or(text);
    let sep = if rest.trim_start().starts_with('}') {
        ""
    } else {
        ","
    };
    format!("{{\"daichi\":{head}{sep}{rest}")
}

/// How the game's copy at `file` compares with `id`'s sources (`None` when there is no copy).
#[must_use]
pub fn compare(project: &Project, id: &str, file: &Path) -> Option<GameCopy> {
    use std::io::Read as _;
    let mut bytes = Vec::with_capacity(1024);
    std::fs::File::open(file)
        .ok()?
        .take(1024)
        .read_to_end(&mut bytes)
        .ok()?;
    let made_from = stamped_source(&bytes);
    Some(
        if made_from.as_deref() == Some(&*source_fingerprint(project, id)) {
            GameCopy::Current
        } else {
            GameCopy::Behind
        },
    )
}

/// The sources' fingerprint the stamp at the head of a rig file names.
fn stamped_source(bytes: &[u8]) -> Option<String> {
    // The stamp is ASCII and comes first; a cut character at the end doesn't matter.
    let head = String::from_utf8_lossy(&bytes[..bytes.len().min(1024)]);
    let at = head.find("\"daichi\"")?;
    let after = &head[at..];
    let key = after.find("\"source\"")?;
    let value = after[key + 8..]
        .trim_start()
        .strip_prefix(':')?
        .trim_start();
    let value = value.strip_prefix('"')?;
    Some(value[..value.find('"')?].to_owned())
}

/// Character files the game can't play yet: its engine has a character player, and it isn't beside
/// the game's content loader.
#[must_use]
pub fn findings(project: &Project) -> Vec<crate::checks::Issue> {
    use crate::checks::{Issue, Severity};
    let game = game_files(project);
    let Some((first, _)) = game.iter().next() else {
        return Vec::new();
    };
    let mut out = Vec::new();
    if plays(project.engine()) && !crate::loader::parts(project).contains(&"characters") {
        out.push(Issue {
            severity: Severity::Error,
            code: "character.no-player".into(),
            message: "the game has character files but no player for them: `daichi content add \
                      characters` brings it, then play them with `characters` from the loader's \
                      `characters.ts`"
                .into(),
            r#ref: Some(format!("character:{first}")),
            ..Issue::default()
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let chars = project.meta_dir().join("characters/wren/moves");
        std::fs::create_dir_all(&chars).unwrap();
        std::fs::write(chars.join("../body.json"), "{}").unwrap();
        std::fs::write(chars.join("idle.move.json"), "{}").unwrap();
        (dir, project)
    }

    #[test]
    #[cfg(unix)]
    fn snapshots_linked_folders_and_rejects_loops() {
        use std::os::unix::fs::symlink;

        let (root, project) = game();
        let dir = character_dir(&project, "wren");
        let shared = root.path().join("art");
        std::fs::create_dir(&shared).unwrap();
        std::fs::write(shared.join("face.png"), b"face").unwrap();
        symlink(&shared, dir.join("parts")).unwrap();
        let copy = tempfile::tempdir().unwrap();
        let source = fingerprint(&dir, Some(copy.path())).unwrap();
        assert_eq!(source, fingerprint(copy.path(), None).unwrap());
        assert_eq!(
            std::fs::read(copy.path().join("parts/face.png")).unwrap(),
            b"face"
        );
        symlink(&shared, shared.join("loop")).unwrap();
        assert!(fingerprint(&dir, None).is_err());
    }

    #[test]
    fn the_stamp_tells_current_from_behind() {
        let (_dir, project) = game();
        let file = path(&project, "wren");
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        let text = stamp(&project, "wren", "{\"joints\":[],\"moves\":{}}");
        let json: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(json["daichi"]["from"], ".daichi/characters/wren");
        assert!(json["joints"].is_array());
        std::fs::write(&file, &text).unwrap();
        assert_eq!(compare(&project, "wren", &file), Some(GameCopy::Current));

        // A move changed in Daichi: the copy is behind.
        let moves = project.meta_dir().join("characters/wren/moves");
        std::fs::write(moves.join("idle.move.json"), "{\"keys\":[]}").unwrap();
        assert_eq!(compare(&project, "wren", &file), Some(GameCopy::Behind));

        // A bake writes it again and it is current.
        let text = stamp(&project, "wren", "{}");
        std::fs::write(&file, &text).unwrap();
        assert_eq!(compare(&project, "wren", &file), Some(GameCopy::Current));
        assert!(serde_json::from_str::<serde_json::Value>(&text).is_ok());

        // The copy changed by hand is still made from the same sources: the next save bakes over it.
        std::fs::write(&file, text.replace('{', "{\"x\":1,")).unwrap();
        assert_eq!(compare(&project, "wren", &file), Some(GameCopy::Current));

        // Its picture size lives in character.json: changing it makes the copy behind.
        std::fs::write(
            project.meta_dir().join("characters/wren/character.json"),
            "{\"atlasScale\":0.5}",
        )
        .unwrap();
        assert_eq!(compare(&project, "wren", &file), Some(GameCopy::Behind));

        // No character player beside a content loader yet: said, with the fix, when its engine has
        // one.
        let codes = |p: &Project| findings(p).into_iter().map(|i| i.code).collect::<Vec<_>>();
        assert_eq!(codes(&project), Vec::<String>::new());
        let mut project = project;
        let mut config = project.config.clone();
        config.engine = Some("phaser".into());
        project.save_config(config).unwrap();
        assert_eq!(codes(&project), ["character.no-player"]);
        let loader = project.root().join("src/content-loader");
        std::fs::create_dir_all(&loader).unwrap();
        std::fs::write(
            loader.join(crate::loader::MANIFEST),
            r#"{ "engine": "phaser", "files": { "characters.ts": "" } }"#,
        )
        .unwrap();
        assert_eq!(codes(&project), Vec::<String>::new());
    }
}
