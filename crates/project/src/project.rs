//! An opened project: its root, its config and the folders Daichi uses.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use crate::config::ProjectConfig;
use crate::engine::EnginePack;
use crate::error::{Error, Result};
use crate::fsutil;

/// `.daichi/`: what Daichi knows (committed, except `local/`).
pub const META_DIR: &str = ".daichi";
/// `.daichi/project.json`.
pub const CONFIG_FILE: &str = "project.json";

/// A Daichi project on disk.
#[derive(Debug, Clone)]
pub struct Project {
    root: PathBuf,
    pub config: ProjectConfig,
    engine: Arc<EnginePack>,
}

impl Project {
    /// Opens the project whose root is `root` (the folder that holds `.daichi/project.json`).
    pub fn open(root: impl Into<PathBuf>) -> Result<Self> {
        let root = root.into();
        let root = plain_path(root.canonicalize().map_err(|e| Error::io(&root, e))?);
        let config_path = root.join(META_DIR).join(CONFIG_FILE);
        if !config_path.is_file() {
            return Err(Error::NotAProject(root));
        }
        let config = fsutil::read_json(&config_path)?;
        Ok(Self::with(root, config))
    }

    fn with(root: PathBuf, config: ProjectConfig) -> Self {
        let engine = Arc::new(EnginePack::load(&root, config.engine.as_deref()));
        Self {
            root,
            config,
            engine,
        }
    }

    /// Walks up from `start` to the nearest folder with `.daichi/project.json`.
    #[must_use]
    pub fn find_root(start: &Path) -> Option<PathBuf> {
        start
            .ancestors()
            .find(|dir| dir.join(META_DIR).join(CONFIG_FILE).is_file())
            .map(Path::to_path_buf)
    }

    /// Re-reads `project.json`, and what Daichi knows about the engine it names.
    pub fn reload(&mut self) -> Result<()> {
        let config = fsutil::read_json(&self.config_path())?;
        *self = Self::with(std::mem::take(&mut self.root), config);
        Ok(())
    }

    /// Writes `config` to `project.json` and keeps it.
    pub fn save_config(&mut self, config: ProjectConfig) -> Result<()> {
        if config.name.trim().is_empty() {
            return Err(Error::Invalid("project name cannot be empty".into()));
        }
        fsutil::write_json(&self.config_path(), &config)?;
        *self = Self::with(std::mem::take(&mut self.root), config);
        Ok(())
    }

    #[must_use]
    pub fn root(&self) -> &Path {
        &self.root
    }

    /// What Daichi knows about the game's engine.
    #[must_use]
    pub fn engine(&self) -> &Arc<EnginePack> {
        &self.engine
    }

    /// The folder the game's page is made in: its `package.json`, `public/` and build are there.
    #[must_use]
    pub fn page_dir(&self) -> PathBuf {
        self.root.join(self.config.page_folder())
    }

    /// The folder with the page's `package.json`: the page's own, else the nearest above it in the
    /// project (the root when there is none).
    #[must_use]
    pub fn package_dir(&self) -> PathBuf {
        self.page_dir()
            .ancestors()
            .take_while(|dir| dir.starts_with(&self.root))
            .find(|dir| dir.join("package.json").is_file())
            .unwrap_or(&self.root)
            .to_owned()
    }

    #[must_use]
    pub fn config_path(&self) -> PathBuf {
        self.meta_dir().join(CONFIG_FILE)
    }

    /// `.daichi/`.
    #[must_use]
    pub fn meta_dir(&self) -> PathBuf {
        self.root.join(META_DIR)
    }

    /// `.daichi/local/`: derived and per-machine state, git-ignored.
    #[must_use]
    pub fn local_dir(&self) -> PathBuf {
        self.meta_dir().join("local")
    }

    #[must_use]
    pub fn direction_dir(&self) -> PathBuf {
        self.meta_dir().join("direction")
    }

    #[must_use]
    pub fn docs_dir(&self) -> PathBuf {
        self.root.join("docs")
    }

    #[must_use]
    pub fn releases_dir(&self) -> PathBuf {
        self.meta_dir().join("releases")
    }

    #[must_use]
    pub fn roadmap_path(&self) -> PathBuf {
        self.meta_dir().join("roadmap.json")
    }

    #[must_use]
    pub fn sections_dir(&self) -> PathBuf {
        self.meta_dir().join("sections")
    }

    /// Resolves a project-relative path, refusing anything outside the project.
    pub fn resolve(&self, relative: &str) -> Result<PathBuf> {
        fsutil::join_inside(&self.root, relative)
    }

    /// The project-relative, `/`-separated form of `path`.
    #[must_use]
    pub fn relative(&self, path: &Path) -> Option<String> {
        fsutil::relative_slash(&self.root, path)
    }
}

/// `\\?\D:\game` (what `canonicalize` gives on Windows) as `D:\game`: cmd.exe, and so npm and
/// the agents' terminals, won't start in the long form.
fn plain_path(path: PathBuf) -> PathBuf {
    if cfg!(windows)
        && let Some(short) = path.to_str().and_then(|s| s.strip_prefix(r"\\?\"))
        && !short.starts_with(r"UNC\")
    {
        return PathBuf::from(short);
    }
    path
}
