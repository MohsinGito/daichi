//! Blender (`model.py`): the user's own Blender runs the script without a window. The script
//! saves the `.glb` to `DAICHI_MODEL_OUT` and renders its picture to `DAICHI_MODEL_PREVIEW`
//! (`DAICHI_MODEL_VIEW` says which view was asked for).

use std::path::{Path, PathBuf};
use std::process::Command;

use super::{Maker, output};
use crate::error::{Error, Result};

pub struct Blender;

/// How many of Blender's last output lines are kept (it prints a lot).
const TAIL: usize = 40;

/// The user's Blender: on the `PATH`, else where its installer puts it.
fn find() -> Option<PathBuf> {
    if let Ok(path) = which::which("blender") {
        return Some(path);
    }
    let mut places = vec![PathBuf::from(
        "/Applications/Blender.app/Contents/MacOS/Blender",
    )];
    if let Some(home) = std::env::var_os("HOME") {
        places.push(PathBuf::from(home).join("Applications/Blender.app/Contents/MacOS/Blender"));
    }
    // Windows keeps one folder per version; the newest name sorts last.
    if let Some(pf) = std::env::var_os("ProgramFiles") {
        let root = PathBuf::from(pf).join("Blender Foundation");
        let mut versions: Vec<PathBuf> = std::fs::read_dir(root)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path().join("blender.exe"))
            .collect();
        versions.sort();
        places.extend(versions.into_iter().rev());
    }
    places.into_iter().find(|p| p.is_file())
}

impl Maker for Blender {
    fn id(&self) -> &'static str {
        "blender"
    }

    fn source(&self) -> &'static str {
        "model.py"
    }

    fn make(&self, source: &Path, glb: &Path, preview: &Path, view: &str) -> Result<String> {
        let blender = find().ok_or_else(|| {
            Error::Invalid(
                "Blender isn't installed (https://www.blender.org/download/); model.sculta \
                 needs nothing installed"
                    .into(),
            )
        })?;
        let mut cmd = Command::new(blender);
        cmd.args([
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "1",
        ])
        .arg("--python")
        .arg(source)
        .env("DAICHI_MODEL_OUT", glb)
        .env("DAICHI_MODEL_PREVIEW", preview)
        .env("DAICHI_MODEL_VIEW", view);
        if let Some(dir) = source.parent() {
            cmd.current_dir(dir);
        }
        let said = output(cmd, "blender")?;
        let lines: Vec<&str> = said.lines().collect();
        Ok(lines[lines.len().saturating_sub(TAIL)..].join("\n"))
    }
}
