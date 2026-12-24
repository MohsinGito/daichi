//! Daichi's copy in a game (doc 29), `.daichi/local/kit/`: `kit/`, `runtime/` and the game's own
//! engine (as `engine/`), with the Vite plugin that puts them in the page and the config that
//! starts the game's dev server with it. It never ships and the game never imports it; without
//! `.daichi/` the game runs the same.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use daichi_project::sources::sources_in;
use daichi_project::{EnginePack, Project, fsutil};
use serde_json::Value;

use crate::error::Result;

/// In the copy: what it was made from ([`stamp`]).
const STAMP: &str = ".daichi-stamp";
/// `kit/src/vite.ts` as JavaScript (`npm run gen:bundles`): Node runs a game's Vite config, and
/// the plugin's own imports aren't there for it.
const VITE_JS: &str = include_str!("../bundles/vite.js");
/// The copy's files are ES modules.
const PACKAGE_JSON: &str = "{ \"type\": \"module\" }\n";
/// Daichi's own Vite config for a game's dev server: the game's config plus the dev link. Only
/// Daichi uses it; the game never imports it, so removing `.daichi/` changes nothing for the game.
const CONFIG: &str = r#"// Written by Daichi (doc 29). Daichi starts the game's dev server with this file: the game's own
// Vite config plus Daichi's dev link. The game never imports it; without .daichi/ the game runs the same.
import { loadConfigFromFile, mergeConfig } from "vite";
import { daichiLink } from "./vite.js";

export default async (env) => {
  const root = process.cwd();
  const game = await loadConfigFromFile(env, process.env.DAICHI_GAME_VITE_CONFIG || undefined, root);
  return mergeConfig(game?.config ?? {}, { plugins: [daichiLink({ root })] });
};
"#;

/// Held while the copy is checked and written: a game's run commands start together, and two
/// writers swapping the same folder in at once make one of them fail (and its game start
/// without the link).
static WRITING: Mutex<()> = Mutex::new(());

/// The copy's files for a game of this engine: `(path in the copy, text)`. Without an engine
/// Daichi knows there is no `engine/`, and the game runs without the link.
fn files(engine: Option<&EnginePack>) -> Vec<(String, &'static str)> {
    let folder = |from: &str, to: &str| -> Vec<_> {
        sources_in(from)
            .map(|(path, text)| (format!("{to}/{path}"), text))
            .collect()
    };
    let mut out = folder("kit/src/", "kit");
    out.extend(folder("runtime/src/", "runtime"));
    if let Some(engine) = engine {
        out.extend(folder(&format!("engines/{}/", engine.id), "engine"));
    }
    out.extend([
        ("vite.js".to_owned(), VITE_JS),
        ("vite.config.mjs".to_owned(), CONFIG),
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

/// Writes Daichi's copy into the game when it is stale. Returns the project-relative path of the
/// Vite config in it.
pub fn ensure_link(project: &Project) -> Result<String> {
    let _writing = WRITING
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let copy = project.local_dir().join("kit");
    let files = files(EnginePack::of(project));
    let stamp = stamp(&files);
    if !std::fs::read_to_string(copy.join(STAMP)).is_ok_and(|s| s == stamp) {
        write_to(&copy, &files, &stamp)?;
    }
    let config = copy.join("vite.config.mjs");
    Ok(project
        .relative(&config)
        .unwrap_or_else(|| config.display().to_string()))
}

/// The env var naming the game's own Vite config when its dev script passes `--config`.
pub const GAME_CONFIG_ENV: &str = "DAICHI_GAME_VITE_CONFIG";

/// How Daichi starts a game's dev server with the link: Vite run directly with Daichi's
/// config, the game's own script arguments kept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DevCommand {
    pub cmd: String,
    /// `node_modules/.bin`, put first on `PATH` the way package managers do.
    pub bin: PathBuf,
    /// The game's own Vite config when its script names one (`--config vite.dev.ts`).
    pub game_config: Option<String>,
}

/// The `package.json` script a run command starts, and what the command adds to it.
fn script_of<'a>(project: &Project, words: &[&'a str]) -> Option<(String, Vec<&'a str>)> {
    let (["npm" | "pnpm" | "yarn" | "bun", "run", script, rest @ ..]
    | ["pnpm" | "yarn" | "bun", script, rest @ ..]
    | ["npm", script @ ("start" | "dev"), rest @ ..]) = words
    else {
        return None;
    };
    let pkg: Value = fsutil::read_json(&project.root().join("package.json")).ok()?;
    let body = pkg.get("scripts")?.get(*script)?.as_str()?.to_owned();
    Some((body, rest.strip_prefix(&["--"]).unwrap_or(rest).to_vec()))
}

/// Whether a run command takes its port from `PORT`, which Daichi sets
/// (`vite --port ${PORT:-5173}`), itself or in the script it starts.
#[must_use]
pub fn takes_port(project: &Project, cmd: &str) -> bool {
    let reads = |s: &str| ["$PORT", "${PORT", "%PORT%"].iter().any(|p| s.contains(p));
    let words: Vec<&str> = cmd.split_whitespace().collect();
    reads(cmd) || script_of(project, &words).is_some_and(|(body, _)| reads(&body))
}

/// The linked form of a run command, when it starts Vite (`npm run dev` whose script is
/// `vite --port 5173`, `pnpm dev`, `bun run dev`, `npx vite`, `vite`). Anything else (several
/// commands, another dev server) runs as written, unlinked.
#[must_use]
pub fn dev_command(project: &Project, cmd: &str, config: &str) -> Option<DevCommand> {
    let root = project.root();
    // Workspaces install Vite in a parent folder's `node_modules`.
    let bin = root
        .ancestors()
        .map(|d| d.join("node_modules").join(".bin"))
        .find(|b| b.join("vite").exists() || b.join("vite.cmd").exists())?;
    let words: Vec<&str> = cmd.split_whitespace().collect();
    let (body, extra): (String, Vec<&str>) = match words.as_slice() {
        ["npx" | "bunx" | "pnpx", "vite", ..] => (words[1..].join(" "), Vec::new()),
        ["vite", ..] => (cmd.to_owned(), Vec::new()),
        words => script_of(project, words)?,
    };
    if body.contains(['&', ';', '|', '>', '<', '`', '$']) {
        return None;
    }
    let mut args = body.split_whitespace();
    if args.next() != Some("vite") {
        return None;
    }
    let mut kept = Vec::new();
    let mut game_config = None;
    let mut all = args.chain(extra).peekable();
    if matches!(all.peek(), Some(&("dev" | "serve"))) {
        all.next();
    }
    while let Some(a) = all.next() {
        if let Some(v) = a.strip_prefix("--config=") {
            game_config = Some(v.to_owned());
        } else if a == "--config" || a == "-c" {
            game_config = all.next().map(str::to_owned);
        } else if matches!(a, "build" | "preview" | "optimize") {
            return None;
        } else {
            kept.push(a);
        }
    }
    kept.extend(["--config", config]);
    Some(DevCommand {
        cmd: format!("vite {}", kept.join(" ")),
        bin,
        game_config,
    })
}

/// A linked Vite command pinned to `port`: the script's own port flags give way, and
/// `--strictPort` makes Vite fail rather than quietly take another port Daichi doesn't know.
#[must_use]
pub fn on_port(cmd: &str, port: u16) -> String {
    let mut out = Vec::new();
    let mut words = cmd.split_whitespace();
    while let Some(w) = words.next() {
        if w == "--port" {
            words.next();
        } else if !(w.starts_with("--port=") || w == "--strictPort") {
            out.push(w.to_owned());
        }
    }
    out.extend(["--port".into(), port.to_string(), "--strictPort".into()]);
    out.join(" ")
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
        ensure_link(&project).unwrap();
        let copy = project.local_dir().join("kit");
        assert!(copy.join("kit/link.ts").is_file());
        std::fs::write(copy.join("kit/gone.ts"), "").unwrap();
        ensure_link(&project).unwrap();
        assert!(copy.join("kit/gone.ts").is_file(), "a current copy stays");
        std::fs::write(copy.join(STAMP), "old").unwrap();
        ensure_link(&project).unwrap();
        assert!(!copy.join("kit/gone.ts").exists());
    }

    #[test]
    fn has_the_games_own_engine_and_no_other() {
        let (_dir, mut project) = project();
        let engine = project.local_dir().join("kit/engine");
        ensure_link(&project).unwrap();
        assert!(!engine.exists(), "no engine is known yet");
        for pack in EnginePack::all() {
            std::fs::write(
                project.root().join("package.json"),
                format!(r#"{{ "dependencies": {{ "{}": "1" }} }}"#, pack.packages[0]),
            )
            .unwrap();
            project.reload().unwrap();
            ensure_link(&project).unwrap();
            let link = std::fs::read_to_string(engine.join("link/index.ts")).unwrap();
            let (_, own) =
                daichi_project::sources::source(&format!("engines/{}/link/index.ts", pack.id))
                    .unwrap();
            assert_eq!(link, own);
        }
    }

    #[test]
    fn links_a_vite_game() {
        let (_dir, project) = project();
        let root = project.root();
        let config = ensure_link(&project).unwrap();
        assert_eq!(config, ".daichi/local/kit/vite.config.mjs");
        assert!(root.join(&config).is_file());

        // Without Vite installed (here or above) the command runs as written.
        if !root
            .ancestors()
            .any(|d| d.join("node_modules/.bin/vite").exists())
        {
            assert_eq!(dev_command(&project, "npm run dev", &config), None);
        }
        std::fs::create_dir_all(root.join("node_modules/.bin")).unwrap();
        std::fs::write(root.join("node_modules/.bin/vite"), "").unwrap();
        std::fs::write(
            root.join("package.json"),
            r#"{ "scripts": { "dev": "vite --port 5173 --host", "alt": "vite dev -c vite.dev.ts",
                 "both": "tsc && vite", "start": "webpack serve" } }"#,
        )
        .unwrap();
        let cmd = |c: &str| dev_command(&project, c, &config);
        let dev = cmd("npm run dev -- --strictPort").unwrap();
        assert_eq!(
            dev.cmd,
            "vite --port 5173 --host --strictPort --config .daichi/local/kit/vite.config.mjs"
        );
        assert_eq!(dev.game_config, None);
        assert_eq!(dev.bin, root.join("node_modules/.bin"));
        let alt = cmd("bun run alt").unwrap();
        assert_eq!(alt.cmd, "vite --config .daichi/local/kit/vite.config.mjs");
        assert_eq!(alt.game_config.as_deref(), Some("vite.dev.ts"));
        assert_eq!(
            cmd("pnpm dev").unwrap().cmd,
            dev.cmd.replace(" --strictPort", "")
        );
        assert_eq!(
            cmd("npx vite --port 3000").unwrap().cmd,
            "vite --port 3000 --config .daichi/local/kit/vite.config.mjs"
        );
        assert_eq!(cmd("npm run both"), None);
        assert_eq!(cmd("npm start"), None);
        assert_eq!(cmd("python -m http.server"), None);
    }

    #[test]
    fn knows_a_command_that_takes_its_port_from_daichi() {
        let (_dir, project) = project();
        std::fs::write(
            project.root().join("package.json"),
            r#"{ "scripts": { "dev": "vite --port ${PORT:-5173} --strictPort", "fixed": "vite --port 5173" } }"#,
        )
        .unwrap();
        assert!(takes_port(&project, "npm run dev"));
        assert!(takes_port(&project, "python serve.py $PORT"));
        assert!(!takes_port(&project, "npm run fixed"));
        assert!(!takes_port(&project, "python serve.py"));
    }
}
