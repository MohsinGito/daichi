//! Study (`docs/plans/study.md`): one catalog per studied game, kept while the project is open
//! and found again when the game's folders change. Topic `project/<id>/study` sends the cards;
//! a game's page and its things come by RPC.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use daichi_intake::sources::{self, Source};
use daichi_intake::study::catalog::{Catalog, GamePage, ItemPage, ItemQuery};
use daichi_intake::study::{self, StudyState};
use daichi_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::handlers::blocking;
use super::project::ProjectHandle;
use super::{Daemon, RpcResult, rpc_error};
use crate::api::RpcErrorCode;

/// Changes to studied games this close together are one refresh of Study.
const SETTLE: Duration = Duration::from_millis(1500);

/// The catalogs of a project's studied games.
#[derive(Default)]
pub struct Studies {
    games: Mutex<HashMap<String, Arc<Catalog>>>,
    /// Bumped on every change, so a catalog found from older files isn't kept.
    changes: AtomicU64,
    /// A refresh of the topic is coming.
    pending: AtomicBool,
}

impl Studies {
    /// A game's catalog: the kept one, else found now.
    pub fn catalog(&self, project: &Project, all: &[Source], game: &Source) -> Arc<Catalog> {
        if let Some(c) = self
            .games
            .lock()
            .expect("studies lock poisoned")
            .get(&game.id)
        {
            return Arc::clone(c);
        }
        let before = self.changes.load(Ordering::Acquire);
        let found = Arc::new(Catalog::build(project, all, game));
        if self.changes.load(Ordering::Acquire) == before {
            self.games
                .lock()
                .expect("studies lock poisoned")
                .insert(game.id.clone(), Arc::clone(&found));
        }
        found
    }

    /// The folders of these sources changed: the games they are part of are found again.
    pub fn changed(&self, ids: &[String]) {
        self.changes.fetch_add(1, Ordering::AcqRel);
        self.games
            .lock()
            .expect("studies lock poisoned")
            .retain(|id, c| !ids.contains(id) && !c.parts.iter().any(|p| ids.contains(p)));
    }

    /// The topic: every game's card.
    pub fn state(&self, project: &Project) -> StudyState {
        let all = sources::list(project);
        StudyState {
            games: study::games(&all)
                .map(|g| self.catalog(project, &all, g).card.clone())
                .collect(),
            areas: study::area_names(),
        }
    }
}

/// `study.page`: one game's page.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct StudyPageParams {
    pub project: String,
    /// The game, or any part of it.
    pub game: String,
}

/// `study.items`: a page of a game's things.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct StudyItemsParams {
    pub project: String,
    pub game: String,
    #[serde(flatten)]
    #[ts(flatten)]
    pub query: ItemQuery,
}

/// The catalog of the game `id` names.
fn catalog_of(handle: &ProjectHandle, project: &Project, id: &str) -> RpcResult<Arc<Catalog>> {
    let all = sources::list(project);
    let game = study::game_of(&all, id)
        .ok_or_else(|| rpc_error(RpcErrorCode::NotFound, format!("no studied game {id}")))?;
    Ok(handle.studies.catalog(project, &all, game))
}

impl Daemon {
    /// Folders under `.daichi/reference/` changed: their games are found again, and Study shows
    /// it once the changes settle.
    pub(crate) fn study_changed(self: &Arc<Self>, handle: &Arc<ProjectHandle>, ids: &[String]) {
        if ids.is_empty() {
            return;
        }
        handle.studies.changed(ids);
        if handle.studies.pending.swap(true, Ordering::AcqRel) {
            return;
        }
        let daemon = Arc::clone(self);
        let handle = Arc::clone(handle);
        tokio::spawn(async move {
            tokio::time::sleep(SETTLE).await;
            handle.studies.pending.store(false, Ordering::Release);
            daemon.publish_parts(&handle, &["study"]).await;
        });
    }

    pub(crate) async fn study_page(
        self: &Arc<Self>,
        params: StudyPageParams,
    ) -> RpcResult<GamePage> {
        let handle = self.project(&params.project)?;
        blocking(move || {
            let project = handle.project();
            let cat = catalog_of(&handle, &project, &params.game)?;
            let mut page = cat.page.clone();
            page.picks = study::pick_rows(&project, &page.id);
            Ok(page)
        })
        .await
    }

    pub(crate) async fn study_items(
        self: &Arc<Self>,
        params: StudyItemsParams,
    ) -> RpcResult<ItemPage> {
        let handle = self.project(&params.project)?;
        blocking(move || {
            let project = handle.project();
            Ok(catalog_of(&handle, &project, &params.game)?.query(&params.query))
        })
        .await
    }
}
