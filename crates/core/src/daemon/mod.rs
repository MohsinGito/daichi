//! The daemon: open projects, their indexes and watchers, the topic hub, and RPC handlers.

pub mod anim;
pub mod board;
mod build;
pub mod code;
pub mod configs;
pub mod design;
pub mod devices;
pub mod drafts;
pub mod economy;
pub mod edits;
pub mod exports;
pub mod fetch;
mod generate;
pub mod hand;
mod handlers;
mod hub;
mod intake;
pub mod link;
mod make;
pub mod peek;
pub mod picture;
pub mod pipeline;
pub mod play;
pub mod playable;
pub mod procs;
mod project;
pub mod pty;
pub mod publish;
pub mod recipes;
mod recorder;
mod releases;
pub mod retention;
mod run;
pub mod scenarios;
mod sessions;
pub mod skins;
pub mod stills;
pub mod study;
pub mod testing;
mod tools;

use std::collections::{BTreeSet, HashMap};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

use daichi_engine::settings::Settings;
use serde_json::Value;

use crate::Config;
use crate::api::{RecentProject, RpcError, RpcErrorCode};
pub use hub::Hub;
pub use project::ProjectHandle;

pub type RpcResult<T> = Result<T, RpcError>;

pub(crate) fn rpc_error(code: RpcErrorCode, message: impl Into<String>) -> RpcError {
    RpcError {
        code,
        message: message.into(),
    }
}

pub(crate) fn internal(err: impl std::fmt::Display) -> RpcError {
    rpc_error(RpcErrorCode::Internal, err.to_string())
}

impl From<daichi_project::Error> for RpcError {
    fn from(err: daichi_project::Error) -> Self {
        use daichi_project::Error as E;
        let code = match &err {
            E::NotAProject(_) => RpcErrorCode::NotFound,
            E::AlreadyInitialized(_) | E::OutsideProject(_) | E::Invalid(_) | E::Json { .. } => {
                RpcErrorCode::Invalid
            }
            E::Io { .. } => RpcErrorCode::Internal,
        };
        rpc_error(code, err.to_string())
    }
}

impl From<daichi_index::Error> for RpcError {
    fn from(err: daichi_index::Error) -> Self {
        internal(err)
    }
}

impl From<daichi_engine::Error> for RpcError {
    fn from(err: daichi_engine::Error) -> Self {
        use daichi_engine::Error as E;
        match err {
            E::Project(e) => e.into(),
            E::Index(e) => e.into(),
            E::NotFound(m) => rpc_error(RpcErrorCode::NotFound, format!("{m} not found")),
            E::Invalid(m) => rpc_error(RpcErrorCode::Invalid, m),
        }
    }
}

/// In the data dir: the games the user opened, latest first.
const RECENT: &str = "projects.json";

/// The games the user opened, latest first. What each is called and made with is asked of the game
/// itself; one whose folder is gone keeps what it was.
#[must_use]
pub fn recent_projects(data_dir: &std::path::Path) -> Vec<RecentProject> {
    let mut recent: Vec<RecentProject> =
        daichi_project::fsutil::read_json(&data_dir.join(RECENT)).unwrap_or_default();
    for r in &mut recent {
        let project = daichi_project::Project::open(&r.path);
        r.exists = !matches!(project, Err(daichi_project::Error::NotAProject(_)));
        if let Ok(project) = project {
            r.engine.clone_from(&project.engine().label);
            r.name = project.config.name;
        }
    }
    recent
}

/// The running daemon. Shared as `Arc<Daemon>` by every connection.
pub struct Daemon {
    pub config: Config,
    pub hub: Hub,
    projects: RwLock<HashMap<String, Arc<ProjectHandle>>>,
    settings: RwLock<Settings>,
    open_lock: tokio::sync::Mutex<()>,
    /// Agent sessions with a process (doc 10).
    sessions: sessions::Sessions,
    /// Run queues per project (doc 07).
    queues: pipeline::Queues,
    /// Dev servers and other run commands (doc 11).
    pub procs: procs::Procs,
    /// Terminals (doc 10).
    pub ptys: pty::Ptys,
    /// API keys for agent processes.
    pub keys: crate::keys::Keys,
    /// Build jobs (doc 16).
    builds: build::Builds,
    /// Devices, toolchains and device logs (doc 16).
    devices: devices::Devices,
    /// Games being played and filmed for Study (plan `study-play`).
    plays: play::Plays,
    /// Publish runs (doc 16).
    publishes: publish::Publishes,
    /// Testing rounds per project: which run plays or fixes, how many at a time.
    test_rounds: testing::TestRounds,
    /// Parts waiting to be published, by project and wait (see [`Daemon::publish_soon`]).
    soon: Mutex<HashMap<(String, Duration), BTreeSet<&'static str>>>,
}

impl Daemon {
    #[must_use]
    pub fn new(config: Config) -> Arc<Self> {
        let settings = Settings::load(&config.data_dir.join("settings.json")).normalized();
        // Fetch (doc 21) reads the user's store accounts from the keychain.
        daichi_intake::fetch::set_accounts(Box::new(crate::keys::Keys::new(&config.data_dir)));
        let daemon = Arc::new(Self {
            hub: Hub::default(),
            projects: RwLock::new(HashMap::new()),
            settings: RwLock::new(settings),
            open_lock: tokio::sync::Mutex::new(()),
            sessions: sessions::Sessions::default(),
            queues: pipeline::Queues::default(),
            procs: procs::Procs::with_ledger(&config.data_dir.join("procs")),
            ptys: pty::Ptys::default(),
            keys: crate::keys::Keys::new(&config.data_dir),
            builds: build::Builds::default(),
            devices: devices::Devices::default(),
            plays: play::Plays::default(),
            publishes: publish::Publishes::default(),
            test_rounds: testing::TestRounds::default(),
            soon: Mutex::default(),
            config,
        });
        daemon.start_runner();
        procs::watch_ports(&daemon);
        daemon
    }

    /// Stops what the daemon started: dev servers, terminals and agent processes.
    pub fn shutdown(&self) {
        self.procs.stop_all(None);
        self.ptys.close_all();
        self.sessions.kill_all();
        self.builds.kill_all();
        self.publishes.stop_all();
        self.devices.kill_all();
        self.plays.stop_all();
    }

    pub(crate) fn settings(&self) -> Settings {
        self.settings
            .read()
            .expect("settings lock poisoned")
            .clone()
    }

    /// The ids of every open project.
    pub(crate) fn project_ids(&self) -> Vec<String> {
        self.projects
            .read()
            .expect("projects lock poisoned")
            .keys()
            .cloned()
            .collect()
    }

    pub(crate) fn project(&self, id: &str) -> RpcResult<Arc<ProjectHandle>> {
        self.projects
            .read()
            .expect("projects lock poisoned")
            .get(id)
            .cloned()
            .ok_or_else(|| rpc_error(RpcErrorCode::NotFound, format!("project {id} is not open")))
    }

    fn open_projects(&self) -> Vec<Arc<ProjectHandle>> {
        let mut list: Vec<_> = self
            .projects
            .read()
            .expect("projects lock poisoned")
            .values()
            .cloned()
            .collect();
        list.sort_by(|a, b| a.id.cmp(&b.id));
        list
    }

    fn save_recent(&self, recent: &[RecentProject]) {
        let path = self.config.data_dir.join(RECENT);
        if let Err(err) = daichi_project::fsutil::write_json(&path, recent) {
            tracing::warn!(%err, "could not save recent projects");
        }
    }

    /// Computes a topic's current state.
    pub async fn snapshot(self: &Arc<Self>, topic: &str) -> RpcResult<Value> {
        if topic == "projects" {
            return serde_json::to_value(self.projects_state().await).map_err(internal);
        }
        if topic == "terminals" {
            return serde_json::to_value(self.ptys.list()).map_err(internal);
        }
        if topic == "devices" {
            return serde_json::to_value(self.devices_snapshot().await?).map_err(internal);
        }
        if topic == "toolchains" {
            return serde_json::to_value(self.toolchains_snapshot().await?).map_err(internal);
        }
        let rest = topic
            .strip_prefix("project/")
            .ok_or_else(|| rpc_error(RpcErrorCode::NotFound, format!("unknown topic {topic}")))?;
        let (id, part) = rest.split_once('/').unwrap_or((rest, ""));
        let handle = self.project(id)?;
        match part {
            "procs" => {
                let config = handle.project().config;
                let procs = tokio::task::spawn_blocking({
                    let daemon = Arc::clone(self);
                    let id = id.to_owned();
                    move || daemon.procs.infos(&id, &config)
                })
                .await
                .map_err(internal)?;
                return serde_json::to_value(procs).map_err(internal);
            }
            "queue" => return serde_json::to_value(self.queues.state(id)).map_err(internal),
            "tests" => {
                return serde_json::to_value(self.tests_snapshot(id).await?).map_err(internal);
            }
            "build" => {
                return serde_json::to_value(self.build_snapshot(id).await?).map_err(internal);
            }
            "publish" => {
                return serde_json::to_value(self.publish_snapshot(id).await?).map_err(internal);
            }
            "build/log" => {
                return serde_json::to_value(self.build_log_snapshot(id)).map_err(internal);
            }
            _ if part.starts_with("device/") => {
                let rest = &part["device/".len()..];
                return serde_json::to_value(self.device_logs_snapshot(&handle, rest)?)
                    .map_err(internal);
            }
            _ => {}
        }
        let part = part.to_owned();
        let settings = self.settings();
        tokio::task::spawn_blocking(move || handle.snapshot(&part, &settings))
            .await
            .map_err(internal)?
    }

    /// Re-publishes every watched topic of a project whose part is in `parts` (`""` is the
    /// summary). Unwatched topics cost nothing.
    pub(crate) async fn publish_parts(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        parts: &[&str],
    ) {
        for part in parts {
            let topic = if part.is_empty() {
                format!("project/{}", handle.id)
            } else {
                format!("project/{}/{part}", handle.id)
            };
            if !self.hub.is_watched(&topic) {
                continue;
            }
            let seq = self.hub.next(&topic);
            match self.snapshot(&topic).await {
                Ok(data) => self.hub.publish(&topic, seq, data),
                Err(err) => tracing::warn!(topic, err = err.message, "snapshot failed"),
            }
        }
        if parts.contains(&"") && self.hub.is_watched("projects") {
            let seq = self.hub.next("projects");
            let state = self.projects_state().await;
            if let Ok(data) = serde_json::to_value(state) {
                self.hub.publish("projects", seq, data);
            }
        }
    }

    /// Publishes `parts` once `wait` has passed, with every part asked for meanwhile: for what
    /// changes many times a second while agents work (their sessions, test runs, the games they
    /// play), so the window redraws it a few times a second at most and stays free for typing.
    pub(crate) fn publish_soon(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        parts: &[&'static str],
        wait: Duration,
    ) {
        let key = (handle.id.clone(), wait);
        let first = {
            let mut soon = self.soon.lock().expect("soon lock poisoned");
            let first = !soon.contains_key(&key);
            soon.entry(key.clone()).or_default().extend(parts);
            first
        };
        if !first {
            return;
        }
        let daemon = Arc::clone(self);
        let handle = Arc::clone(handle);
        tokio::spawn(async move {
            tokio::time::sleep(wait).await;
            let parts = daemon
                .soon
                .lock()
                .expect("soon lock poisoned")
                .remove(&key)
                .unwrap_or_default();
            let parts: Vec<&str> = parts.into_iter().collect();
            daemon.publish_parts(&handle, &parts).await;
        });
    }

    pub(crate) async fn projects_state(self: &Arc<Self>) -> crate::api::ProjectsState {
        let handles = self.open_projects();
        let settings = self.settings();
        let data_dir = self.config.data_dir.clone();
        let (open, recent) = tokio::task::spawn_blocking(move || {
            let open = handles
                .iter()
                .filter_map(|h| h.summary(&settings).ok())
                .collect();
            (open, recent_projects(&data_dir))
        })
        .await
        .unwrap_or_default();
        crate::api::ProjectsState { open, recent }
    }
}
