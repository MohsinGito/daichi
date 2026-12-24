//! Economy and Progression tabs: which files exist and which are copied from a
//! reference, the reference's own values for the "ghost", CSV writes, and the two ways to edit a
//! copied file (a change on the copy, or "make it ours"). JSON edits go through `content.patch`
//! like every other content file, so they are live patches with undo.

use std::sync::Arc;

use daichi_engine::content_files;
use daichi_intake::datalock::{self, Generated, Transform};
use daichi_project::content::ECONOMY_LISTS;
use daichi_project::{ContentKind, Project, classify_owned, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use ts_rs::TS;

use super::handlers::blocking;
use super::{Daemon, RpcResult, rpc_error};
use crate::api::{Ack, ProjectRef, RpcErrorCode};

fn has_ext(file: &str, ext: &str) -> bool {
    std::path::Path::new(file)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(ext))
}

fn invalid(msg: impl Into<String>) -> crate::api::RpcError {
    rpc_error(RpcErrorCode::Invalid, msg)
}

/// Most reference rows sent for a ghost.
const GHOST_ROWS: usize = 2_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum EconomyFileKind {
    /// `currencies`, `sources`, `sinks`, `unlocks`, `tuning`.
    List,
    Curve,
    /// Any other table (`skus.csv`, copied reference tables).
    Table,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyFile {
    /// The name edits use (`/src/economy/curves/player-xp.csv`).
    pub file: String,
    /// The list name or curve id (`sources`, `player-xp`).
    pub id: String,
    pub kind: EconomyFileKind,
    #[ts(optional)]
    pub generated: Option<Generated>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyFiles {
    /// The game's economy folder, or where it goes (`/src/economy`): new files are made there.
    pub folder: String,
    pub files: Vec<EconomyFile>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyFileParams {
    pub project: String,
    /// The name edits use.
    pub file: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyReference {
    #[ts(optional)]
    pub source: Option<String>,
    pub columns: Vec<String>,
    #[ts(type = "Record<string, unknown>[]")]
    pub rows: Vec<Map<String, Value>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyWriteParams {
    pub project: String,
    /// A CSV by the name edits use (`/src/economy/curves/player-xp.csv`).
    pub file: String,
    pub text: String,
}

/// An edit to a copied file, kept as a transform on the mapping ("copy, with changes").
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct EconomyChangeParams {
    pub project: String,
    pub file: String,
    /// `set` (one cell, filtered by `where`) or `mul` (scale a column).
    pub op: String,
    pub field: String,
    #[ts(type = "unknown")]
    pub value: Value,
    #[serde(default, rename = "where")]
    #[ts(rename = "where", type = "Record<string, unknown>")]
    pub filter: Map<String, Value>,
}

/// The economy file's path from the game's root, for the name edits use.
fn economy_file(file: &str) -> Result<&str, crate::api::RpcError> {
    file.strip_prefix('/')
        .filter(|rel| {
            classify_owned(rel)
                .is_some_and(|c| matches!(c.kind, ContentKind::Economy | ContentKind::Curve))
        })
        .ok_or_else(|| {
            invalid(format!(
                "{file}: not an economy file (/…/economy/*.json|csv, /…/economy/curves/*.csv)"
            ))
        })
}

fn list_files(project: &Project) -> EconomyFiles {
    let generated = datalock::generated(project);
    let files = content_files::owned(project)
        .into_iter()
        .filter_map(|rel| {
            let c = classify_owned(&rel)?;
            let id = c.id?;
            let kind = match c.kind {
                ContentKind::Curve => EconomyFileKind::Curve,
                ContentKind::Economy if has_ext(&rel, "csv") => EconomyFileKind::Table,
                ContentKind::Economy => EconomyFileKind::List,
                _ => return None,
            };
            Some(EconomyFile {
                generated: generated.iter().find(|g| g.file == rel).cloned(),
                file: content_files::name(project, &rel),
                id,
                kind,
            })
        })
        .collect();
    let list = content_files::place(project, ContentKind::Economy, ECONOMY_LISTS[0]);
    let folder = list.rsplit_once('/').map_or("", |(folder, _)| folder);
    EconomyFiles {
        folder: content_files::name(project, folder),
        files,
    }
}

impl Daemon {
    pub(crate) async fn economy_files(
        self: &Arc<Self>,
        params: ProjectRef,
    ) -> RpcResult<EconomyFiles> {
        let handle = self.project(&params.project)?;
        blocking(move || Ok(list_files(&handle.project()))).await
    }

    pub(crate) async fn economy_reference(
        self: &Arc<Self>,
        params: EconomyFileParams,
    ) -> RpcResult<EconomyReference> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            let file = economy_file(&params.file)?;
            Ok(
                match datalock::reference_rows(&project, file, GHOST_ROWS).map_err(invalid)? {
                    Some((source, (columns, rows))) => EconomyReference {
                        source: Some(source),
                        columns,
                        rows,
                    },
                    None => EconomyReference {
                        source: None,
                        columns: Vec::new(),
                        rows: Vec::new(),
                    },
                },
            )
        })
        .await
    }

    /// Writes an economy CSV (a curve shape from the Progression tab). The running game picks it
    /// up through the Vite plugin; copied files must be made ours first.
    pub(crate) async fn economy_write(
        self: &Arc<Self>,
        params: EconomyWriteParams,
    ) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            let file = economy_file(&params.file)?;
            if !has_ext(file, "csv") {
                return Err(invalid("JSON economy files change through content.patch"));
            }
            if datalock::generated(&project).iter().any(|g| g.file == file) {
                return Err(invalid(format!(
                    "{file} is copied from a reference; make it ours before changing its shape"
                )));
            }
            let path = project.resolve(file)?;
            fsutil::write_atomic(&path, params.text.as_bytes())?;
            Ok(Ack { ok: true })
        })
        .await
    }

    pub(crate) async fn economy_change(
        self: &Arc<Self>,
        params: EconomyChangeParams,
    ) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            let file = economy_file(&params.file)?;
            if !matches!(params.op.as_str(), "set" | "mul") {
                return Err(invalid("op is set or mul"));
            }
            let t = Transform {
                op: params.op,
                field: Some(params.field),
                value: params.value,
                filter: params.filter,
            };
            datalock::add_transform(&project, file, t).map_err(invalid)?;
            Ok(Ack { ok: true })
        })
        .await
    }

    pub(crate) async fn economy_detach(
        self: &Arc<Self>,
        params: EconomyFileParams,
    ) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            let file = economy_file(&params.file)?;
            datalock::detach(&project, file).map_err(invalid)?;
            Ok(Ack { ok: true })
        })
        .await
    }
}
