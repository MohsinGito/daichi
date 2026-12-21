//! 3D models (`daichi model`): each is a small source file in `.daichi/models/<id>/` that a maker
//! turns into the `.glb` the game loads, plus a picture of it (`preview.png`) for the agent to
//! look at. Sculta builds `model.sculta` (free, through npm), Blender runs `model.py` (free, when
//! the user has it). Paid 3D services are `daichi gen model` providers, not makers.
//!
//! **Makers are plugins** like `Harness`: one file implementing [`Maker`] plus one line in
//! [`all`].

mod blender;
mod sculta;

use std::path::{Path, PathBuf};
use std::process::Command;

use daichi_project::Project;

use crate::error::{Error, Result};

pub use sculta::run as sculta;

/// Turns a source file into a `.glb` and its picture.
pub trait Maker: Sync {
    /// Stable id (`sculta`).
    fn id(&self) -> &'static str;
    /// The source file it reads in the model's folder (`model.sculta`).
    fn source(&self) -> &'static str;
    /// Makes `glb` (its folder exists) and, when it can, `preview` from `source`, with the model's
    /// folder as the working directory. Returns what the maker said.
    fn make(&self, source: &Path, glb: &Path, preview: &Path, view: &str) -> Result<String>;
}

static SCULTA: sculta::Sculta = sculta::Sculta;
static BLENDER: blender::Blender = blender::Blender;

/// Every maker, in the order a folder's source is looked for. Add new ones here.
#[must_use]
pub fn all() -> Vec<&'static dyn Maker> {
    vec![&SCULTA, &BLENDER]
}

/// What one make wrote, project-relative.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Made {
    pub maker: &'static str,
    pub glb: String,
    /// Absent when the maker drew no picture.
    pub preview: Option<String>,
    pub said: String,
}

/// `.daichi/models/<id>/`.
pub fn dir(project: &Project, id: &str) -> Result<PathBuf> {
    Ok(daichi_project::fsutil::join_inside(
        &project.meta_dir().join("models"),
        id,
    )?)
}

/// Where `<id>.glb` goes: `<to>/<id>.glb`, `to` defaulting to `project.json` `assets.models`.
pub fn glb_path(project: &Project, id: &str, to: Option<&str>) -> Result<PathBuf> {
    let folder = to
        .or(project.config.assets.models.as_deref())
        .map(|f| f.trim_matches('/'))
        .filter(|f| !f.is_empty())
        .ok_or_else(|| {
            Error::Invalid(
                "no models folder: set `assets.models` in .daichi/project.json (e.g. \
                 public/assets/models) or pass --to <folder>"
                    .into(),
            )
        })?;
    Ok(project.resolve(&format!("{folder}/{id}.glb"))?)
}

/// Makes model `id` from its source with the maker that reads it.
pub fn make(project: &Project, id: &str, to: Option<&str>, view: &str) -> Result<Made> {
    let dir = dir(project, id)?;
    let (maker, source) = all()
        .into_iter()
        .map(|m| (m, dir.join(m.source())))
        .find(|(_, s)| s.is_file())
        .ok_or_else(|| {
            let names: Vec<&str> = all().iter().map(|m| m.source()).collect();
            Error::Invalid(format!("no {} in .daichi/models/{id}/", names.join(" or ")))
        })?;
    let glb = glb_path(project, id, to)?;
    let preview = dir.join("preview.png");
    if let Some(parent) = glb.parent() {
        std::fs::create_dir_all(parent).map_err(|e| io(parent, &e))?;
    }
    // A picture left from an earlier make would pass for this one.
    let _ = std::fs::remove_file(&preview);
    let said = maker.make(&source, &glb, &preview, view)?;
    if !glb.is_file() {
        return Err(Error::Invalid(format!(
            "{said}\n{} ran but wrote no {}",
            maker.source(),
            rel(project, &glb)
        )));
    }
    Ok(Made {
        maker: maker.id(),
        glb: rel(project, &glb),
        preview: preview.is_file().then(|| rel(project, &preview)),
        said,
    })
}

fn rel(project: &Project, path: &Path) -> String {
    project
        .relative(path)
        .unwrap_or_else(|| path.display().to_string())
}

fn io(path: &Path, e: &std::io::Error) -> Error {
    Error::Invalid(format!("{}: {e}", path.display()))
}

/// Runs `cmd`, returning stdout and stderr together; a failed run is an error carrying them.
fn output(mut cmd: Command, what: &str) -> Result<String> {
    let out = cmd
        .output()
        .map_err(|e| Error::Invalid(format!("can't run {what}: {e}")))?;
    let mut text = String::from_utf8_lossy(&out.stdout).trim_end().to_owned();
    let err = String::from_utf8_lossy(&out.stderr);
    if !err.trim().is_empty() {
        if !text.is_empty() {
            text.push('\n');
        }
        text.push_str(err.trim_end());
    }
    if out.status.success() {
        Ok(text)
    } else {
        Err(Error::Invalid(format!(
            "{what} failed ({}):\n{text}",
            out.status
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project(models: Option<&str>) -> (tempfile::TempDir, Project) {
        let tmp = tempfile::tempdir().unwrap();
        let mut p =
            daichi_project::init::init(tmp.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let mut config = p.config.clone();
        config.assets.models = models.map(str::to_owned);
        p.save_config(config).unwrap();
        (tmp, p)
    }

    #[test]
    fn glb_goes_to_the_models_folder_or_to() {
        let (_tmp, p) = project(Some("public/assets/models/"));
        assert_eq!(
            glb_path(&p, "props/crate", None).unwrap(),
            p.root().join("public/assets/models/props/crate.glb")
        );
        assert_eq!(
            glb_path(&p, "crate", Some("assets/3d")).unwrap(),
            p.root().join("assets/3d/crate.glb")
        );
        let (_t, bare) = project(None);
        assert!(glb_path(&bare, "crate", None).is_err());
        assert!(dir(&p, "../escape").is_err());
    }

    #[test]
    fn make_needs_a_source() {
        let (_t, p) = project(Some("models"));
        let err = make(&p, "crate", None, "quad").unwrap_err().to_string();
        assert!(err.contains("model.sculta or model.py"), "{err}");
    }
}
