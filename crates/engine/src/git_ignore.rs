//! `.daichi/.gitignore`: what an agent makes while it works (tries, checks, film frames, Daichi's
//! own logs) and demo characters stay out of git; finished work (docs, content, approved art, a
//! character's body, parts and moves) goes in. Daichi keeps its block up to date; lines the user
//! adds outside it stay.

use std::fmt::Write as _;

use daichi_project::{Project, fsutil};

use crate::characters;
use crate::demos::demo_of;

const START: &str = "# Daichi: start (kept up to date by Daichi; add your own lines outside)";
const END: &str = "# Daichi: end";

/// Work folders, relative to `.daichi/`.
const WORK: &[&str] = &[
    // Sessions, renders, caches, shots.
    "local/",
    // Art requests with their references and tries; the image used is copied into the game or
    // `design/art/`.
    "art/",
    // Test runs: what agents found while playing the game.
    "tests/",
    // A character's rigging work: film frames, ask sheets, checks, cut and stack previews, crops,
    // region maps.
    "characters/*/rig/film/",
    "characters/*/rig/asks/",
    "characters/*/rig/audit/",
    "characters/*/rig/cut/",
    "characters/*/rig/stack/",
    "characters/*/scene/crops/",
    "characters/*/rig/*.npy",
    ".DS_Store",
];

/// The block for `project`: the work folders, then one line per demo character (they come back
/// from Characters → Demos).
#[must_use]
pub fn block(project: &Project) -> String {
    let mut out = format!("{START}\n");
    for line in WORK {
        out.push_str(line);
        out.push('\n');
    }
    for c in characters::list(project) {
        if demo_of(&c.data).is_some() {
            let _ = writeln!(out, "characters/{}/", c.id);
        }
    }
    out.push_str(END);
    out.push('\n');
    out
}

/// Writes Daichi's block into `.daichi/.gitignore`, replacing the old one.
pub fn sync(project: &Project) {
    let path = project.meta_dir().join(".gitignore");
    let old = std::fs::read_to_string(&path).unwrap_or_default();
    let mut rest = String::new();
    let mut inside = false;
    for line in old.lines() {
        match line {
            START => inside = true,
            END => inside = false,
            // `local/` from an older `init` is in the block now.
            "local/" | ".DS_Store" => {}
            _ if !inside => {
                rest.push_str(line);
                rest.push('\n');
            }
            _ => {}
        }
    }
    let new = format!("{}{}", block(project), rest.trim_start_matches('\n'));
    if new != old
        && let Err(err) = fsutil::write_atomic(&path, new.as_bytes())
    {
        tracing::warn!(%err, "could not update .daichi/.gitignore");
    }
}
