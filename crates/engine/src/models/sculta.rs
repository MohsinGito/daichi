//! Sculta (`model.sculta`): a free modeling engine for agents, run from npm at the version Daichi
//! pins, so its language matches what `daichi model sculta spec` prints. It runs as its own
//! program (GPL), never linked into Daichi.

use std::path::Path;
use std::process::Command;

use super::{Maker, output};
use crate::error::{Error, Result};

/// The npm package and version every `daichi model` call runs.
pub const PACKAGE: &str = "sculta-3d@0.4.7";

pub struct Sculta;

/// `npx -y sculta-3d@<pinned> <args>`, ready to run.
fn command(args: &[&str]) -> Result<Command> {
    let npx = which::which("npx").map_err(|_| {
        Error::Invalid("npx isn't installed: install Node from https://nodejs.org".into())
    })?;
    let mut cmd = Command::new(npx);
    cmd.args(["-y", PACKAGE]).args(args);
    Ok(cmd)
}

/// Runs any Sculta command with the terminal's input and output (`daichi model sculta spec`).
/// Returns whether it succeeded.
pub fn run(args: &[String]) -> Result<bool> {
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    command(&args)?
        .status()
        .map(|s| s.success())
        .map_err(|e| Error::Invalid(format!("can't run sculta: {e}")))
}

impl Maker for Sculta {
    fn id(&self) -> &'static str {
        "sculta"
    }

    fn source(&self) -> &'static str {
        "model.sculta"
    }

    fn make(&self, source: &Path, glb: &Path, preview: &Path, view: &str) -> Result<String> {
        let (glb, preview, source) = (
            glb.to_string_lossy(),
            preview.to_string_lossy(),
            source.to_string_lossy(),
        );
        let mut cmd = command(&[
            "eval", "--strict", "--scene", "--out", &glb, "--render", &preview, "--view", view,
            &source,
        ])?;
        if let Some(dir) = Path::new(source.as_ref()).parent() {
            cmd.current_dir(dir);
        }
        output(cmd, "sculta")
    }
}
