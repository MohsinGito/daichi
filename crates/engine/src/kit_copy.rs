//! Daichi's copy in a game (doc 29), `.daichi/local/kit/`: `kit/`, `runtime/` and the engine the
//! game uses (as `engine/`, unless the game has that itself in `.daichi/engine/`), with the programs
//! that serve the game's page and put them in it. It never ships and the game never imports it;
//! without `.daichi/` the game runs the same.

use std::path::Path;
use std::sync::Mutex;

use daichi_project::sources::sources_in;
use daichi_project::{EnginePack, Project};

use crate::error::Result;

/// In the copy: what it was made from ([`stamp`]).
const STAMP: &str = ".daichi-stamp";
/// `kit/src/vite.ts` and `kit/src/serve.ts` as JavaScript (`npm run gen:bundles`): they run under
/// the game's Node, which has no TypeScript and none of their imports.
const VITE_JS: &str = include_str!("../bundles/vite.js");
const SERVE_JS: &str = include_str!("../bundles/serve.js");
/// The same for a page that isn't on Vite: what serves it (`kit/src/serveFolder.ts`), and the kit
/// in one file for that page (`kit/src/index.ts`).
const SERVE_FOLDER_JS: &str = include_str!("../bundles/serve-folder.js");
const KIT_JS: &str = include_str!("../bundles/kit.js");
/// `kit/src/head.ts` as the classic script that goes first in a page: its time, sound and console
/// are Daichi's to hold.
pub const HEAD_JS: &str = include_str!("../bundles/head.js");
/// The copy's files are ES modules.
const PACKAGE_JSON: &str = "{ \"type\": \"module\" }\n";

/// Held while the copy is checked and written: a game's run commands start together, and two
/// writers swapping the same folder in at once make one of them fail (and its game start
/// without the link).
static WRITING: Mutex<()> = Mutex::new(());

/// The copy's files for a game of this engine: `(path in the copy, text)`. An own pack isn't
/// copied, and for an engine nobody has a folder for there is none.
fn files(engine: &EnginePack) -> Vec<(String, &'static str)> {
    let folder = |from: &str, to: &str| -> Vec<_> {
        sources_in(from)
            .map(|(path, text)| (format!("{to}/{path}"), text))
            .collect()
    };
    let mut out = folder("kit/src/", "kit");
    out.extend(folder("runtime/src/", "runtime"));
    if !engine.is_own() {
        out.extend(folder(&format!("engines/{}/", engine.id), "engine"));
    }
    out.extend([
        ("vite.js".to_owned(), VITE_JS),
        ("serve.js".to_owned(), SERVE_JS),
        ("serve-folder.js".to_owned(), SERVE_FOLDER_JS),
        ("kit.js".to_owned(), KIT_JS),
        ("head.js".to_owned(), HEAD_JS),
        ("package.json".to_owned(), PACKAGE_JSON),
    ]);
    out
}

/// What the copy is made from (FNV-1a over its paths and texts).
fn stamp(files: &[(String, &str)]) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in files
        .iter()
        .flat_map(|(path, text)| path.bytes().chain(text.bytes()))
    {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{h:016x}")
}

/// Writes the copy into `target`: beside it first, then swapped in, so the game never sees half
/// of it.
fn write_to(target: &Path, files: &[(String, &str)], stamp: &str) -> Result<()> {
    // Its own name per process, so another Daichi (the CLI) writing at once can't remove it.
    let tmp = target.with_extension(format!("daichi-tmp-{}", std::process::id()));
    let io = |p: &Path, e| daichi_project::Error::io(p, e);
    if tmp.exists() {
        std::fs::remove_dir_all(&tmp).map_err(|e| io(&tmp, e))?;
    }
    for (rel, text) in files {
        let path = tmp.join(rel);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| io(parent, e))?;
        }
        std::fs::write(&path, text).map_err(|e| io(&path, e))?;
    }
    std::fs::write(tmp.join(STAMP), stamp).map_err(|e| io(&tmp, e))?;
    if target.exists() {
        std::fs::remove_dir_all(target).map_err(|e| io(target, e))?;
    }
    std::fs::rename(&tmp, target).map_err(|e| io(target, e))?;
    Ok(())
}

/// Writes Daichi's copy into the game when it is stale.
pub fn ensure(project: &Project) -> Result<()> {
    let _writing = WRITING
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let copy = project.local_dir().join("kit");
    let files = files(project.engine());
    let stamp = stamp(&files);
    if !std::fs::read_to_string(copy.join(STAMP)).is_ok_and(|s| s == stamp) {
        write_to(&copy, &files, &stamp)?;
    }
    Ok(())
}

/// The command that starts the page of a game with Daichi's link, in the page's folder (`client/`,
/// or empty for the project's own).
#[must_use]
pub fn serve(folder: &str, port: u16) -> String {
    let up = "../".repeat(folder.matches('/').count());
    format!("node {up}.daichi/local/kit/serve.js {port}")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> (tempfile::TempDir, Project) {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        (dir, project)
    }

    #[test]
    fn a_stale_copy_is_replaced_whole() {
        let (_dir, project) = project();
        ensure(&project).unwrap();
        let copy = project.local_dir().join("kit");
        assert!(copy.join("kit/link.ts").is_file());
        std::fs::write(copy.join("kit/gone.ts"), "").unwrap();
        ensure(&project).unwrap();
        assert!(copy.join("kit/gone.ts").is_file(), "a current copy stays");
        std::fs::write(copy.join(STAMP), "old").unwrap();
        ensure(&project).unwrap();
        assert!(!copy.join("kit/gone.ts").exists());
    }

    #[test]
    fn has_the_games_own_engine_and_no_other() {
        let (_dir, mut project) = project();
        let engine = project.local_dir().join("kit/engine");
        ensure(&project).unwrap();
        assert!(!engine.exists(), "the game has no engine yet");
        for pack in EnginePack::all() {
            let mut config = project.config.clone();
            config.engine = Some(pack.id.clone());
            project.save_config(config).unwrap();
            ensure(&project).unwrap();
            // One whose games don't join has no link: then nothing of the one before is left either.
            let link = std::fs::read_to_string(engine.join("link/index.ts")).ok();
            let own =
                daichi_project::sources::source(&format!("engines/{}/link/index.ts", pack.id))
                    .map(|(_, text)| text.to_string());
            assert_eq!(link, own);
        }
        // The game brings its own: that one is used where it is.
        let own = project.meta_dir().join("engine");
        std::fs::create_dir_all(&own).unwrap();
        std::fs::write(own.join("engine.json"), r#"{ "id": "mine" }"#).unwrap();
        project.reload().unwrap();
        ensure(&project).unwrap();
        assert!(!engine.exists());
    }

    #[test]
    fn starts_the_page_from_its_own_folder() {
        assert_eq!(serve("", 5173), "node .daichi/local/kit/serve.js 5173");
        assert_eq!(
            serve("apps/client/", 80),
            "node ../../.daichi/local/kit/serve.js 80"
        );
    }
}
