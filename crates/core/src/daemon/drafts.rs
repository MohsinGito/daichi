//! Save and Reset for Play's edits (Scene, Game, Scenarios). A drag or a field in Play shows in
//! the game at once and is written as usual, but stays unsaved: the file's state at the last
//! Save is kept (`edits.rs`, `Draft`). Save keeps the edits; Reset puts every unsaved file back.
//! The unsaved list is remembered in `.daichi/local/unsaved-edits.json`, so a restart doesn't
//! quietly keep them.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use daichi_project::fsutil;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use ts_rs::TS;

use super::edits::{Draft, Note};
use super::handlers::blocking;
use super::{Daemon, ProjectHandle, RpcResult, rpc_error};
use crate::api::{ProjectRef, RpcErrorCode};

const FILE: &str = "unsaved-edits.json";

fn path(local: &Path) -> PathBuf {
    local.join(FILE)
}

/// The unsaved files remembered from before a restart.
#[must_use]
pub fn load(local: &Path) -> BTreeMap<String, Draft> {
    fsutil::read_json(&path(local)).unwrap_or_default()
}

/// Remembers the unsaved files (or forgets the file when there are none).
pub fn persist(handle: &ProjectHandle) {
    let local = handle.project().local_dir();
    let drafts = handle.edits.drafts();
    let result = if drafts.is_empty() {
        match std::fs::remove_file(path(&local)) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    } else {
        fsutil::write_json(&path(&local), &drafts).map_err(|e| e.to_string())
    };
    if let Err(err) = result {
        tracing::warn!(%err, "could not remember unsaved edits");
    }
}

/// `edits.reset`: what was put back, and what was left because something else changed it since.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ResetResult {
    pub reset: Vec<String>,
    /// Changed by someone else (an agent, an editor) after the edit: left as it is.
    pub skipped: Vec<String>,
}

/// Every file a Reset puts back is one undo step. It is a Play edit itself: it takes the file back
/// to its last Save, and undoing it makes the file unsaved again.
fn reset_note(group: &str) -> Note<'_> {
    Note {
        label: "Reset unsaved edits",
        group: Some(group),
        draft: true,
    }
}

impl Daemon {
    pub(crate) async fn edits_save(
        self: &Arc<Self>,
        params: ProjectRef,
    ) -> RpcResult<crate::api::Ack> {
        let handle = self.project(&params.project)?;
        self.flush_edits(&handle).await;
        handle.edits.keep_drafts();
        let h = Arc::clone(&handle);
        blocking(move || {
            persist(&h);
            Ok(())
        })
        .await?;
        self.publish_parts(&handle, &["edits"]).await;
        Ok(crate::api::Ack { ok: true })
    }

    pub(crate) async fn edits_reset(
        self: &Arc<Self>,
        params: ProjectRef,
    ) -> RpcResult<ResetResult> {
        let handle = self.project(&params.project)?;
        let drafts = handle.edits.drafts();
        let group = format!("reset-{}", daichi_engine::util::now_ms());
        let root = handle.root();
        let mut out = ResetResult {
            reset: Vec::new(),
            skipped: Vec::new(),
        };
        let mut reload = serde_json::Map::new();
        let project = handle.project();
        let rules = &project.engine().rules;
        for (file, draft) in drafts {
            match draft {
                Draft::Json { before, after } => {
                    if handle.edits.current(&root, &file).ok().as_ref() != Some(&after) {
                        out.skipped.push(file);
                        continue;
                    }
                    let ops = [json!({ "op": "add", "path": "", "value": before })];
                    if let Err(err) = handle.edits.patch(&root, &file, &ops, reset_note(&group)) {
                        tracing::warn!(%err, file, "could not reset");
                        out.skipped.push(file);
                        continue;
                    }
                    let text = fsutil::format_json(&before);
                    let rel = daichi_project::content::rel_of(&file);
                    let _ = super::hand::observe(&root, rules, rel, Some(&text), None);
                    reload.insert(file.clone(), before);
                    out.reset.push(file);
                }
                Draft::Text { before, after } => {
                    let h = Arc::clone(&handle);
                    let f = file.clone();
                    let g = group.clone();
                    let done = blocking(move || Ok(reset_code(&h, &f, before, &after, &g))).await?;
                    if done {
                        out.reset.push(file);
                    } else {
                        out.skipped.push(file);
                    }
                }
            }
        }
        for file in &out.skipped {
            handle.edits.forget_draft(file);
        }
        if !reload.is_empty() {
            handle.links.send(
                None,
                &json!({ "type": "reload", "files": Value::Object(reload) }),
            );
        }
        self.flush_edits(&handle).await;
        let h = Arc::clone(&handle);
        blocking(move || {
            persist(&h);
            Ok(())
        })
        .await?;
        self.publish_parts(&handle, &["edits", "hand"]).await;
        if out.reset.is_empty() && !out.skipped.is_empty() {
            return Err(rpc_error(
                RpcErrorCode::Invalid,
                "Those files were changed by something else since, so they were left as they are",
            ));
        }
        Ok(out)
    }
}

/// Puts a code file back as it was at the last Save, when it still holds what Daichi last wrote.
/// The page reloads for it (the running game shows the edited values).
fn reset_code(
    handle: &ProjectHandle,
    file: &str,
    before: String,
    after: &str,
    group: &str,
) -> bool {
    let root = handle.root();
    let Ok(abs) = fsutil::join_inside(&root, file) else {
        return false;
    };
    let Ok(now) = std::fs::read_to_string(&abs) else {
        return false;
    };
    if now != after {
        return false;
    }
    if let Err(err) = fsutil::write_atomic(&abs, before.as_bytes()) {
        tracing::warn!(%err, file, "could not reset");
        return false;
    }
    let _ = super::hand::observe(
        &root,
        &handle.project().engine().rules,
        file,
        Some(&before),
        None,
    );
    handle
        .edits
        .record_code(file, now, before, reset_note(group), None);
    true
}
