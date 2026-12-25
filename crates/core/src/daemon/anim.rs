//! Rigged characters (doc 19): topic `project/<id>/anim/<character>` (body, moves, parts) and
//! the RPCs that create a rig, save its body and moves, add part images, render, check and
//! bake it. Also the animation library and the decoded reference rigs (study only). A registered
//! rig is re-baked (or its pictures drawn again) shortly after its files change, so the game always
//! plays the latest moves.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::Engine as _;
use daichi_engine::anim::{self, AnimState, Library, ReferenceRig};
use daichi_engine::anim_sheet;
use daichi_engine::anim_tool::{self};
use daichi_engine::characters::{self, CharacterEntry};
use daichi_engine::demos::{self, Demo};
use daichi_engine::scene::{self, Scene};
use daichi_index::Usage;
use daichi_project::{ContentKind, fsutil};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use super::handlers::blocking;
use super::{Daemon, ProjectHandle, RpcResult, rpc_error};
use crate::api::{Ack, Empty, ProjectRef, RpcErrorCode};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimCreateParams {
    pub project: String,
    pub id: String,
    /// Body template: humanoid, quadruped, flyer, serpent, blob or prop.
    pub template: String,
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Animation tab group: character, prop, ui or fx (default: from the template).
    #[ts(optional)]
    #[serde(default, rename = "use", skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimFromArtParams {
    pub project: String,
    /// The character to animate it as (made when new).
    pub id: String,
    /// Project path of the picture (`.daichi/art/<id>/results/v2/hero.png`).
    pub image: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimBodySaveParams {
    pub project: String,
    pub id: String,
    #[ts(type = "import(\"./serde_json/JsonValue\").JsonValue")]
    pub body: Value,
}

/// A piece picture's outline for the Bend tool (`anim.outline`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct AnimOutlineParams {
    pub project: String,
    pub id: String,
    /// The picture, as the piece names it.
    pub image: String,
    /// Its opaque box on the canvas (x, y, w, h); measured when left out.
    #[serde(default, rename = "box")]
    #[ts(rename = "box", optional)]
    pub bounds: Option<[f64; 4]>,
    /// 1–10: fewer or more points (5 matches Make mesh).
    pub detail: f64,
    /// Pixels grown around the picture.
    pub padding: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimMoveSaveParams {
    pub project: String,
    pub id: String,
    pub name: String,
    #[ts(type = "import(\"./serde_json/JsonValue\").JsonValue")]
    pub data: Value,
    /// The move's name before, when renaming it.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimMoveParams {
    pub project: String,
    pub id: String,
    pub name: String,
}

/// What deleting a character (or one of its moves) would break.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CharacterUsageParams {
    pub project: String,
    pub id: String,
    /// One move: only the places that play it.
    #[ts(optional)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub r#move: Option<String>,
}

/// Whether the game loads the character, and the content that uses it (or plays the move).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CharacterUsage {
    pub registered: bool,
    pub usages: Vec<Usage>,
}

/// One dropped part image.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimPartUpload {
    /// File name (`hand_f--fist.png`).
    pub name: String,
    /// PNG bytes, base64.
    pub data: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimPartsAddParams {
    pub project: String,
    pub id: String,
    /// Upload into an outfit's folder (`parts/<outfit>/`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub outfit: Option<String>,
    pub files: Vec<AnimPartUpload>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct DemoAddParams {
    pub project: String,
    /// The demo's id (`heroine`).
    pub demo: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimIdParams {
    pub project: String,
    pub id: String,
}

/// How long a registered rig's files must be quiet before it is re-baked.
const REBAKE_AFTER: Duration = Duration::from_millis(1500);

/// A character's `rig/` folder holds the agent's working files (film frames, cut-outs, asks):
/// nothing the Animation tab or the game reads, and an agent writes hundreds of them, so they
/// don't refresh the character.
pub(crate) fn rig_work(rel: &str) -> bool {
    rel.strip_prefix(".daichi/characters/")
        .and_then(|r| r.split_once('/'))
        .is_some_and(|(_, rest)| rest.starts_with("rig/"))
}

/// Characters whose authoring folder (`.daichi/characters/<id>/`) these paths touch.
pub(crate) fn authored_ids(rels: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = rels
        .iter()
        .filter(|rel| !rig_work(rel))
        .filter_map(|rel| rel.strip_prefix(".daichi/characters/")?.split_once('/'))
        .map(|(id, _)| id.to_owned())
        .filter(|id| daichi_project::content::is_valid_id(id))
        .collect();
    ids.sort();
    ids.dedup();
    ids
}

/// Characters whose scene (`scene.json` or a drawn piece) or rig parts these paths touch: a part
/// redrawn in place goes back into the scene.
pub(crate) fn scene_ids(rels: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = rels
        .iter()
        .filter_map(|rel| rel.strip_prefix(".daichi/characters/")?.split_once('/'))
        .filter(|(_, rest)| {
            *rest == "scene.json"
                || rest.starts_with("scene/pieces/")
                || rest
                    .strip_prefix("parts/")
                    .is_some_and(|f| f.matches('/').count() <= 1)
        })
        .map(|(id, _)| id.to_owned())
        .filter(|id| daichi_project::content::is_valid_id(id))
        .collect();
    ids.sort();
    ids.dedup();
    ids
}

const APPLY_AFTER: Duration = Duration::from_millis(600);

/// A slot lives for the entire worker, including while it is blocked packing a rig.
/// Saves overwrite the deadlines in this slot, never enqueue another worker.
#[derive(Default)]
pub(super) struct RigJobs {
    closed: bool,
    slots: HashMap<String, Slot>,
}

#[derive(Default)]
struct Slot {
    scene: Option<Instant>,
    bake: Option<Instant>,
    wake: Arc<tokio::sync::Notify>,
}

enum Step {
    Wait(Instant, Arc<tokio::sync::Notify>),
    Apply,
    Bake,
}

impl RigJobs {
    pub(super) fn close(&mut self) {
        self.closed = true;
        for (_, slot) in self.slots.drain() {
            slot.wake.notify_one();
        }
    }

    fn request(&mut self, id: &str, scene: bool, now: Instant) -> bool {
        if self.closed {
            return false;
        }
        let start = !self.slots.contains_key(id);
        let slot = self.slots.entry(id.to_owned()).or_default();
        if scene {
            slot.scene = Some(now + APPLY_AFTER);
        }
        slot.bake = Some(now + REBAKE_AFTER);
        if !start {
            slot.wake.notify_one();
        }
        start
    }

    fn step(&mut self, id: &str, now: Instant) -> Option<Step> {
        let slot = self.slots.get_mut(id)?;
        let Some(deadline) = slot.scene.or(slot.bake) else {
            self.slots.remove(id);
            return None;
        };
        if deadline > now {
            return Some(Step::Wait(deadline, Arc::clone(&slot.wake)));
        }
        if slot.scene.take().is_some() {
            return Some(Step::Apply);
        }
        slot.bake = None;
        Some(Step::Bake)
    }

    fn current(&self, id: &str, applying: bool) -> bool {
        self.slots
            .get(id)
            .is_some_and(|slot| slot.scene.is_none() && (applying || slot.bake.is_none()))
    }
}

pub(super) fn schedule(handle: &Arc<ProjectHandle>, rels: &[String]) {
    let scenes = scene_ids(rels);
    let now = Instant::now();
    for id in authored_ids(rels) {
        let scene = scenes.binary_search(&id).is_ok();
        if handle
            .rig_jobs
            .lock()
            .expect("rig jobs")
            .request(&id, scene, now)
        {
            tokio::spawn(run_jobs(Arc::clone(handle), id));
        }
    }
}

async fn run_jobs(handle: Arc<ProjectHandle>, id: String) {
    loop {
        let step = handle
            .rig_jobs
            .lock()
            .expect("rig jobs")
            .step(&id, Instant::now());
        let apply = match step {
            None => return,
            Some(Step::Wait(deadline, wake)) => {
                tokio::select! {
                    () = tokio::time::sleep_until(deadline.into()) => {},
                    () = wake.notified() => {},
                }
                continue;
            }
            Some(Step::Apply) => true,
            Some(Step::Bake) => false,
        };
        let h = Arc::clone(&handle);
        let character = id.clone();
        let done = tokio::task::spawn_blocking(move || {
            let current = || {
                h.rig_jobs
                    .lock()
                    .expect("rig jobs")
                    .current(&character, apply)
            };
            let project = h.project();
            if !current()
                || !project
                    .meta_dir()
                    .join("characters")
                    .join(&character)
                    .join("body.json")
                    .is_file()
            {
                return Ok(());
            }
            if apply {
                let start = Instant::now();
                let result = anim_tool::apply_if_current(&project, &character, current)?;
                tracing::debug!(
                    character,
                    elapsed_ms = start.elapsed().as_millis(),
                    written = result.written.len(),
                    "applied scene"
                );
            } else {
                if let Some(b) = anim_tool::rebake_if_needed(&project, &character, current)? {
                    tracing::debug!(character, bytes = b.bytes, "re-baked rig");
                }
                if let Some(s) = anim_sheet::export_if_needed(&project, &character, current)? {
                    tracing::debug!(character, pictures = s.pictures, "exported again");
                }
            }
            Ok::<_, daichi_engine::Error>(())
        })
        .await;
        match done {
            Ok(Err(e))
                if handle
                    .rig_jobs
                    .lock()
                    .expect("rig jobs")
                    .current(&id, apply) =>
            {
                tracing::warn!(character=id,apply,error=%e,"character update failed");
            }
            Ok(_) => {}
            Err(e) => tracing::warn!(character=id,apply,error=%e,"character worker failed"),
        }
    }
}

/// Topic parts for the characters whose folder these project-relative paths touch.
pub(crate) fn anim_parts(rels: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = rels
        .iter()
        .filter(|rel| !rig_work(rel))
        .filter_map(|rel| {
            if let Some(rest) = rel.strip_prefix(".daichi/characters/") {
                rest.split_once('/').map(|(id, _)| id.to_owned())
            } else {
                // The game's copy of a rig, wherever it keeps it.
                daichi_project::content::classify(rel)
                    .filter(|f| matches!(f.kind, ContentKind::Rig | ContentKind::Sheet))
                    .and_then(|f| f.id)
            }
        })
        .filter(|id| daichi_project::content::is_valid_id(id))
        .collect();
    ids.sort();
    ids.dedup();
    ids.into_iter().map(|id| format!("anim/{id}")).collect()
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimSceneSaveParams {
    pub project: String,
    pub id: String,
    pub scene: Scene,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AnimPieceImageParams {
    pub project: String,
    pub id: String,
    pub piece: String,
    /// The edited PNG, base64.
    pub data: String,
}

impl Daemon {
    async fn publish_anim(self: &Arc<Self>, handle: &Arc<ProjectHandle>, id: &str) {
        let part = format!("anim/{id}");
        self.publish_parts(handle, &[part.as_str(), "characters"])
            .await;
    }

    pub(crate) async fn anim_create(
        self: &Arc<Self>,
        params: AnimCreateParams,
    ) -> RpcResult<CharacterEntry> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out = blocking(move || {
            Ok(anim::create(
                &h.project(),
                &params.id,
                &params.template,
                params.name.as_deref(),
                params.group.as_deref(),
            )?)
        })
        .await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    pub(crate) async fn anim_from_art(
        self: &Arc<Self>,
        params: AnimFromArtParams,
    ) -> RpcResult<CharacterEntry> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out =
            blocking(move || Ok(anim::from_art(&h.project(), &params.id, &params.image)?)).await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    pub(crate) async fn anim_body_save(
        self: &Arc<Self>,
        params: AnimBodySaveParams,
    ) -> RpcResult<AnimState> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out =
            blocking(move || Ok(anim::save_body(&h.project(), &params.id, &params.body)?)).await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    /// The body with fresh meshes for its bendy pieces (Rust builder, doc 19, engine split), not saved.
    pub(crate) async fn anim_body_remesh(
        self: &Arc<Self>,
        params: AnimBodySaveParams,
    ) -> RpcResult<Value> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        blocking(move || Ok(anim::remesh_body(&h.project(), &params.id, &params.body)?)).await
    }

    /// A piece picture's outline traced from its alpha (canvas px), not saved.
    pub(crate) async fn anim_outline(
        self: &Arc<Self>,
        params: AnimOutlineParams,
    ) -> RpcResult<Vec<[f64; 2]>> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        blocking(move || {
            Ok(anim::outline_piece(
                &h.project(),
                &params.id,
                &params.image,
                params.bounds,
                params.detail,
                params.padding,
            )?)
        })
        .await
    }

    pub(crate) async fn anim_move_save(
        self: &Arc<Self>,
        params: AnimMoveSaveParams,
    ) -> RpcResult<AnimState> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out = blocking(move || {
            Ok(anim::save_move(
                &h.project(),
                &params.id,
                &params.name,
                &params.data,
                params.previous.as_deref(),
            )?)
        })
        .await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    pub(crate) async fn anim_move_delete(
        self: &Arc<Self>,
        params: AnimMoveParams,
    ) -> RpcResult<AnimState> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out = blocking(move || Ok(anim::delete_move(&h.project(), &params.id, &params.name)?))
            .await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    /// Whether the game loads a character and which actors or scenes use it (or play one move),
    /// so the UI can warn before deleting it.
    pub(crate) async fn character_usage(
        self: &Arc<Self>,
        params: CharacterUsageParams,
    ) -> RpcResult<CharacterUsage> {
        let handle = self.project(&params.project)?;
        blocking(move || {
            let project = handle.project();
            let mut usages = handle
                .index
                .lock()
                .expect("index lock poisoned")
                .uses(&format!("character:{}", params.id))?;
            if let Some(name) = &params.r#move {
                usages.retain(|u| {
                    fsutil::read_json::<Value>(&project.root().join(&u.path))
                        .is_ok_and(|json| characters::plays_clip(&json, &params.id, name))
                });
            }
            Ok(CharacterUsage {
                registered: characters::is_registered(&project, &params.id),
                usages,
            })
        })
        .await
    }

    pub(crate) async fn character_delete(self: &Arc<Self>, params: AnimIdParams) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        blocking(move || Ok(characters::delete(&h.project(), &params.id)?)).await?;
        self.publish_anim(&handle, &id).await;
        Ok(Ack { ok: true })
    }

    pub(crate) async fn anim_parts_add(
        self: &Arc<Self>,
        params: AnimPartsAddParams,
    ) -> RpcResult<AnimState> {
        let handle = self.project(&params.project)?;
        let mut files = Vec::with_capacity(params.files.len());
        for f in params.files {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(f.data.as_bytes())
                .map_err(|e| {
                    rpc_error(
                        RpcErrorCode::Invalid,
                        format!("{}: not base64 ({e})", f.name),
                    )
                })?;
            files.push((f.name, bytes));
        }
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out = blocking(move || {
            Ok(anim::add_parts(
                &h.project(),
                &params.id,
                params.outfit.as_deref(),
                files,
            )?)
        })
        .await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    /// Saves Build's scene edits: just the file. The watcher applies it to the rig a moment
    /// later, in the background.
    pub(crate) async fn anim_scene_save(
        self: &Arc<Self>,
        params: AnimSceneSaveParams,
    ) -> RpcResult<AnimState> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let id = params.id.clone();
        let out = blocking(move || {
            let project = h.project();
            scene::save(&project, &params.id, &params.scene)?;
            Ok(anim::state(&project, &params.id)?)
        })
        .await?;
        self.publish_anim(&handle, &id).await;
        Ok(out)
    }

    /// A piece's picture edited in Build; returns its character-relative path.
    pub(crate) async fn anim_piece_image(
        self: &Arc<Self>,
        params: AnimPieceImageParams,
    ) -> RpcResult<String> {
        let handle = self.project(&params.project)?;
        let png = base64::engine::general_purpose::STANDARD
            .decode(params.data.as_bytes())
            .map_err(|e| rpc_error(RpcErrorCode::Invalid, format!("not base64 ({e})")))?;
        blocking(move || {
            Ok(scene::save_piece_image(
                &handle.project(),
                &params.id,
                &params.piece,
                &png,
            )?)
        })
        .await
    }

    pub(crate) async fn anim_library(self: &Arc<Self>, _params: Empty) -> RpcResult<Library> {
        // Parses the embedded JSON; small, but off the async workers like every other read.
        blocking(|| Ok(anim::library())).await
    }

    pub(crate) async fn anim_references(
        self: &Arc<Self>,
        params: ProjectRef,
    ) -> RpcResult<Vec<ReferenceRig>> {
        let handle = self.project(&params.project)?;
        blocking(move || Ok(anim::references(&handle.project()))).await
    }

    pub(crate) async fn demo_list(self: &Arc<Self>, params: ProjectRef) -> RpcResult<Vec<Demo>> {
        let handle = self.project(&params.project)?;
        blocking(move || Ok(demos::list(&handle.project()))).await
    }

    /// Copies a demo into the project as a character of its own (never usable in game).
    pub(crate) async fn demo_add(
        self: &Arc<Self>,
        params: DemoAddParams,
    ) -> RpcResult<CharacterEntry> {
        let handle = self.project(&params.project)?;
        let h = Arc::clone(&handle);
        let out = blocking(move || Ok(demos::add(&h.project(), &params.demo)?)).await?;
        self.publish_parts(&handle, &["characters"]).await;
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rig_work_files_do_not_refresh_the_character() {
        let rels = vec![".daichi/characters/seal/rig/film/idle/f0001.png".to_owned()];
        assert_eq!(anim_parts(&rels), Vec::<String>::new());
        assert_eq!(authored_ids(&rels), Vec::<String>::new());
        let rels = vec![".daichi/characters/seal/parts/body.png".to_owned()];
        assert_eq!(anim_parts(&rels), ["anim/seal"]);
    }

    #[test]
    fn edits_during_a_bake_merge_and_close_drops_outstanding_work() {
        let mut jobs = RigJobs::default();
        let t = Instant::now();
        assert!(jobs.request("bird", false, t));
        let start = t + REBAKE_AFTER;
        assert!(matches!(jobs.step("bird", start), Some(Step::Bake)));
        assert!(jobs.current("bird", false));
        for i in 0..20 {
            assert!(!jobs.request("bird", i == 0, start));
        }
        assert!(!jobs.current("bird", false));
        assert!(jobs.request("fox", false, start));
        assert!(matches!(jobs.step("bird", start), Some(Step::Wait(..))));
        assert!(matches!(
            jobs.step("bird", start + APPLY_AFTER),
            Some(Step::Apply)
        ));
        assert!(jobs.current("bird", true));
        assert!(matches!(
            jobs.step("bird", start + REBAKE_AFTER),
            Some(Step::Bake)
        ));
        assert!(jobs.step("bird", start + REBAKE_AFTER).is_none());
        assert!(!jobs.slots.contains_key("bird"));
        assert!(matches!(
            jobs.step("fox", start + REBAKE_AFTER),
            Some(Step::Bake)
        ));
        jobs.close();
        assert!(!jobs.current("fox", false));
        assert!(!jobs.request("bird", false, start));
        assert!(jobs.slots.is_empty());
    }
}
