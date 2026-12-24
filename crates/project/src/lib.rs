//! The Daichi project model (plan doc 03).
//!
//! A game folder holds its design docs in `docs/` and one Daichi folder, `.daichi/`: what Daichi
//! knows (direction, roadmap and releases; `local/` is git-ignored). The game's content files are
//! its own, anywhere in its source. This crate reads and writes `project.json`, classifies
//! content files into kinds and ids, validates them against the JSON Schemas, and knows the
//! device presets used by Game view and lint.

pub mod code_rules;
pub mod config;
pub mod content;
pub mod devices;
pub mod engine;
pub mod error;
pub mod fsutil;
pub mod init;
pub mod project;
pub mod recognise;
pub mod schema;
pub mod sources;
pub mod states;

pub use config::{Design, ProjectConfig, RunCommand, Start};
pub use content::{ContentKind, ContentRef};
pub use devices::{Device, builtin_devices};
pub use engine::{EnginePack, EngineProgram};
pub use error::{Error, Result};
pub use project::Project;
