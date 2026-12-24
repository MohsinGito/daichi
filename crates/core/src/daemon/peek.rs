//! An agent's own copy of the running game (`daichi link open`): a hidden page that stays open
//! between its commands and joins like any other page, as a session of its own. The user's pages
//! are never touched by it.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use daichi_engine::show::capture::{default_device, game_url};
use daichi_engine::show::page::{Act, HiddenPage, shot_file};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use super::devices::encode;
use super::handlers::blocking;
use super::procs::ProcStatus;
use super::{Daemon, ProjectHandle, RpcResult, internal, rpc_error};
use crate::api::{ProjectRef, RpcErrorCode};

/// How long the game's page may take to answer once its program is started.
const START_WAIT: Duration = Duration::from_secs(60);

/// The hidden pages of one project, by session.
#[derive(Default)]
pub struct Peeks(Mutex<HashMap<String, Arc<HiddenPage>>>);

/// What to do in an agent's own copy of the game.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "do", rename_all = "lowercase")]
#[ts(export)]
pub enum PeekAct {
    /// Opens it, on a Scenario when one is named. `edit`: standing still with the editor on, as
    /// Scene view opens it.
    Open {
        #[serde(default)]
        scenario: Option<String>,
        #[serde(default)]
        inputs: Option<Value>,
        #[serde(default)]
        edit: bool,
        /// Width and height (CSS px); the project's first device when absent.
        #[serde(default)]
        size: Option<(f64, f64)>,
        /// As on a touch screen: a finger clicks and drags, not the mouse.
        #[serde(default)]
        touch: bool,
    },
    /// A picture, called `name`.
    Shot {
        name: String,
    },
    /// A click at a point of the page (CSS px).
    Click {
        x: f64,
        y: f64,
    },
    /// The pointer goes to a point, with nothing pressed.
    Move {
        x: f64,
        y: f64,
    },
    /// Pressed at a point, moved to another in `ms`, and let go.
    Drag {
        x: f64,
        y: f64,
        to: (f64, f64),
        ms: u32,
    },
    /// Holds keys down (`ArrowRight`, `ArrowRight+Space`).
    Key {
        keys: String,
        ms: u32,
    },
    /// Runs JavaScript in the page.
    Eval {
        code: String,
    },
    Close,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PeekParams {
    pub project: String,
    /// The copy's session: `agent`, or one for each agent.
    pub session: String,
    pub act: PeekAct,
}

/// What came of it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PeekDone {
    /// The page's address, the picture's path, or what the JavaScript gave.
    pub value: Value,
    /// Why it couldn't be done.
    pub error: Option<String>,
    /// What the page's console said since the last one.
    pub console: Vec<String>,
}

impl Daemon {
    /// What the project's running games have said.
    pub(crate) async fn link_state(
        self: &Arc<Self>,
        params: ProjectRef,
    ) -> RpcResult<super::link::LinkState> {
        let handle = self.project(&params.project)?;
        blocking(move || Ok(handle.links.state())).await
    }

    /// One thing in an agent's own copy of the game.
    pub(crate) async fn link_page(self: &Arc<Self>, params: PeekParams) -> RpcResult<PeekDone> {
        let handle = self.project(&params.project)?;
        let session = params.session;
        let local = handle.project().local_dir();
        let act = match params.act {
            PeekAct::Close => {
                let was_open = handle.peeks.close(&session);
                handle.links.forget(&session);
                self.publish_parts(&handle, &["link"]).await;
                return Ok(PeekDone {
                    value: was_open.into(),
                    ..PeekDone::default()
                });
            }
            PeekAct::Open {
                scenario,
                inputs,
                edit,
                size,
                touch,
            } => {
                let mut query = vec!["daichi=game".to_owned()];
                query.extend(scenario.map(|id| format!("scenario={}", encode(&id))));
                query.extend(inputs.map(|i| format!("inputs={}", encode(&i.to_string()))));
                query.extend(edit.then(|| "edit=1".to_owned()));
                let (url, _) = self
                    .game_page(&handle, &query.join("&"), &session, self.config.port)
                    .await?;
                let device = default_device(&handle.project());
                let (width, height) =
                    size.unwrap_or_else(|| device.map_or((390.0, 844.0), |d| (d.width, d.height)));
                Act::Open {
                    url,
                    width,
                    height,
                    dpr: 1.0,
                    touch,
                }
            }
            PeekAct::Shot { name } => Act::Shot {
                file: shot_file(&local, &name),
            },
            PeekAct::Click { x, y } => Act::Click { x, y },
            PeekAct::Move { x, y } => Act::Move { x, y },
            PeekAct::Drag { x, y, to, ms } => Act::Drag { x, y, to, ms },
            PeekAct::Key { keys, ms } => Act::Key { keys, ms },
            PeekAct::Eval { code } => Act::Eval { code },
        };
        blocking(move || {
            let page = if matches!(act, Act::Open { .. }) {
                // Another browser each time: a new player, and nothing of the last page stays.
                handle.peeks.close(&session);
                handle.links.forget(&session);
                handle.peeks.start(&session)?
            } else {
                handle.peeks.page(&session)?
            };
            let done = page.act(&act).map_err(internal)?;
            let value = match act {
                Act::Open { url, .. } => url.into(),
                Act::Shot { file } => file.display().to_string().into(),
                _ => done.value,
            };
            Ok(PeekDone {
                value,
                error: done.error,
                console: done.console,
            })
        })
        .await
    }

    /// The address that opens the game's page with `query`, joined to Daichi as `session` through
    /// `link_port`, and the page's own port. Starts the page's program when it isn't running.
    pub(crate) async fn game_page(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        query: &str,
        session: &str,
        link_port: u16,
    ) -> RpcResult<(String, u16)> {
        let invalid = |message: String| rpc_error(RpcErrorCode::Invalid, message);
        // As the file says it now: it may have changed a moment ago, for this very start.
        let mut project = handle.project();
        project.reload().map_err(|e| invalid(e.to_string()))?;
        let config = project.config;
        let run = config.client().ok_or_else(|| {
            invalid(
                "no run.client in project.json: it says how the game's page starts. On Vite: \
                 \"run\": { \"client\": { \"vite\": \".\", \"port\": 5173 } }"
                    .into(),
            )
        })?;
        if run.port().is_none() {
            return Err(invalid("run.client in project.json has no port".into()));
        }
        let now = || {
            let infos = self.procs.infos(&handle.id, &config);
            infos.into_iter().find(|p| p.name == "client")
        };
        // Somebody else's page may be on its port: then this one starts on another.
        if now().is_some_and(|p| p.pid.is_none()) {
            self.start_proc(&handle.id, "client").await?;
        }
        let started = std::time::Instant::now();
        let port = loop {
            let p = now().ok_or_else(|| invalid("no run.client in project.json".into()))?;
            let port = p.port.unwrap_or_default();
            if p.port_open {
                break port;
            }
            if p.status != ProcStatus::Running || started.elapsed() > START_WAIT {
                return Err(invalid(format!(
                    "the game's page doesn't answer on port {port}. Its program said:\n{}",
                    p.lines.join("\n")
                )));
            }
            tokio::time::sleep(Duration::from_millis(200)).await;
        };
        let project = handle.project();
        let token = blocking(move || Ok(daichi_build::devices::link_token(&project))).await?;
        let link = format!(
            "ws://localhost:{link_port}/link?project={}&session={}&token={token}",
            handle.id,
            encode(session)
        );
        let base = run
            .url
            .clone()
            .unwrap_or_else(|| format!("http://localhost:{port}/"));
        let query = format!("{query}&daichiLink={}", encode(&link));
        Ok((game_url(&base, &query), port))
    }
}

impl Peeks {
    fn pages(&self) -> std::sync::MutexGuard<'_, HashMap<String, Arc<HiddenPage>>> {
        self.0.lock().expect("peeks lock poisoned")
    }

    fn start(&self, session: &str) -> RpcResult<Arc<HiddenPage>> {
        let page = Arc::new(HiddenPage::start().map_err(internal)?);
        self.pages().insert(session.to_owned(), Arc::clone(&page));
        Ok(page)
    }

    /// The session's page.
    fn page(&self, session: &str) -> RpcResult<Arc<HiddenPage>> {
        let page = self.pages().get(session).map(Arc::clone);
        page.filter(|page| page.alive()).ok_or_else(|| {
            rpc_error(
                RpcErrorCode::Invalid,
                "you have no copy of the game open: `daichi link open`",
            )
        })
    }

    /// Ends the session's page, whatever it is doing; whether there was one.
    fn close(&self, session: &str) -> bool {
        let page = self.pages().remove(session);
        if let Some(page) = &page {
            page.close();
        }
        page.is_some_and(|page| !page.alive())
    }
}
