//! One open project: its index, sections, last check results and file watcher.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

use daichi_engine::checks::{self, CheckKind, CheckStatus, Severity};
use daichi_engine::sections::Registry;
use daichi_engine::settings::Settings;
use daichi_engine::{direction, docs, releases};
use daichi_index::Index;
use daichi_project::Project;
use notify::{EventKind, RecommendedWatcher, RecursiveMode};
use notify_debouncer_full::{DebounceEventResult, Debouncer, NoCache, new_debouncer_opt};
use serde_json::Value;
use tokio::sync::mpsc;

use super::{Daemon, RpcResult, internal, rpc_error};
use crate::api::{ChecksState, FileVersions, ProjectHealth, ProjectSummary, RpcErrorCode};

/// Top-level folders never watched (dependencies, build output, VCS).
const UNWATCHED: [&str; 10] = [
    ".git",
    "node_modules",
    "dist",
    "build",
    "target",
    "coverage",
    ".vite",
    ".next",
    ".turbo",
    ".cache",
];

/// How often test runs are re-published while their files change.
const TESTS_EVERY: Duration = Duration::from_secs(1);

/// Collects bursts of file events into one update (doc 25 Part E: 100 ms is one batch).
const DEBOUNCE: Duration = Duration::from_millis(100);

/// A batch this big (a branch switch, a big agent change) rescans everything and reloads the
/// running games once, instead of applying file by file.
const BIG_BATCH: usize = 50;

/// What one batch of file changes was (doc 25 Part E), after the model caught up with it.
#[derive(Debug, Default)]
pub struct Batch {
    /// Topic parts to re-publish.
    pub parts: BTreeSet<&'static str>,
    /// Content files changed, relative to the content folder.
    pub content: Vec<String>,
    /// Game code files changed, relative to the root.
    pub code: Vec<String>,
    /// Asset files changed: `(image | audio | model, path in that folder)`.
    pub assets: Vec<(&'static str, String)>,
    /// Content that uses a changed file, directly or through other content (`scene:forest`
    /// for a changed `actor:hero`).
    pub dependents: Vec<String>,
    /// Hand-set values a running session just changed (doc 25 Part D).
    pub conflicts: Vec<super::hand::HandEdit>,
    /// More than [`BIG_BATCH`] files: the games reload once.
    pub big: bool,
}

pub struct ProjectHandle {
    pub id: String,
    pub project: RwLock<Project>,
    pub index: Mutex<Index>,
    pub registry: RwLock<Registry>,
    pub checks: Mutex<ChecksState>,
    /// Running games connected over the live link.
    pub links: super::link::Links,
    /// Live edits from Scene view and the inspector: in-memory files, save timer, undo/redo.
    pub edits: super::edits::Edits,
    /// The UI gallery's background renders: whether one runs and its last problem.
    pub thumbs: Mutex<ThumbsRun>,
    pub(super) rig_jobs: Mutex<super::anim::RigJobs>,
    /// Pictures Daichi's window is asked to draw for agents (`daichi pic export`).
    pub renders: super::picture::Renders,
    /// Video stills Daichi's window is asked to draw for agents (`daichi video look`).
    pub stills: super::stills::Stills,
    /// When "Agent drives" last looked for a retention leak to fix (doc 22).
    pub retention_drive: Mutex<Option<std::time::Instant>>,
    /// Action previews waiting for the user's confirm (doc 09).
    pub previews: super::run::Previews,
    /// Scenarios the play check is running now (doc 29).
    pub scenario_runs: Mutex<Vec<String>>,
    /// Studied games, each found once per change (topic `study`).
    pub studies: super::study::Studies,
    /// When each file last changed on disk (topic `files`), so the UI reloads changed pictures.
    files: Mutex<FileVersions>,
    watcher: Mutex<Option<Debouncer<RecommendedWatcher, NoCache>>>,
}

/// State of the thumbnail renderer kept between renders.
#[derive(Debug, Default)]
pub struct ThumbsRun {
    pub rendering: bool,
    /// What the running render covers: `(layouts, devices)`.
    pub current: Option<(Vec<String>, Vec<String>)>,
    pub error: Option<String>,
    /// A render asked for while one ran: `(layouts, devices)`, run next.
    pub pending: Option<(Vec<String>, Vec<String>)>,
}

/// A stable, readable id for a project folder: `wren-hollow-3f9a1c`.
#[must_use]
pub fn project_id(root: &Path) -> String {
    let name = root
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("project");
    let slug: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    // FNV-1a: stable across runs, unlike the std hasher.
    let mut hash: u32 = 0x811c_9dc5;
    for byte in root.to_string_lossy().bytes() {
        hash ^= u32::from(byte);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    format!("{}-{:06x}", slug.trim_matches('-'), hash & 0x00ff_ffff)
}

impl ProjectHandle {
    /// Opens a project and brings its index up to date (blocking).
    pub fn open(project: Project) -> RpcResult<Self> {
        // Docs moved from `.daichi/docs/` to the game's own `docs/`; old games move once.
        let old_docs = project.meta_dir().join("docs");
        if old_docs.is_dir() && !project.docs_dir().exists() {
            if let Err(err) = std::fs::rename(&old_docs, project.docs_dir()) {
                tracing::warn!(%err, "could not move .daichi/docs to docs");
            }
        }
        // Comments and their pictures left by sessions from before (Daichi quit or crashed).
        daichi_engine::sessions::drop_all_comments(&project);
        let mut index = Index::open(&project)?;
        index.refresh()?;
        let registry = Registry::load(&project);
        let edits = super::edits::Edits::default();
        let own: Vec<String> = daichi_engine::content_files::owned(&project)
            .iter()
            .filter(|rel| {
                // Characters are big and nobody edits them by hand: Daichi makes them.
                daichi_project::classify_owned(rel)
                    .is_none_or(|f| f.kind != daichi_project::ContentKind::Rig)
            })
            .map(|rel| daichi_engine::content_files::name(&project, rel))
            .chain(daichi_engine::retention::edit_names(&project))
            .collect();
        edits.prime(&project.content_paths(), &own);
        // Play edits left unsaved before a restart stay unsaved.
        let drafts = super::drafts::load(&project.local_dir());
        for (file, d) in &drafts {
            if let super::edits::Draft::Text { after, .. } = d {
                edits.follow_code(file, after);
            }
        }
        edits.restore_drafts(drafts);
        // Code files with hand-set values: an agent's change to them can be undone (doc 25).
        for e in super::hand::load(project.root()).edits {
            if e.kind == "code" {
                if let Ok(text) = std::fs::read_to_string(project.root().join(&e.file)) {
                    edits.follow_code(&e.file, &text);
                }
            }
        }
        Ok(Self {
            id: project_id(project.root()),
            project: RwLock::new(project),
            index: Mutex::new(index),
            registry: RwLock::new(registry),
            checks: Mutex::new(ChecksState::default()),
            links: super::link::Links::default(),
            edits,
            thumbs: Mutex::new(ThumbsRun::default()),
            rig_jobs: Mutex::default(),
            renders: super::picture::Renders::default(),
            stills: super::stills::Stills::default(),
            retention_drive: Mutex::new(None),
            previews: super::run::Previews::default(),
            scenario_runs: Mutex::new(Vec::new()),
            studies: super::study::Studies::default(),
            files: Mutex::new(FileVersions::default()),
            watcher: Mutex::new(None),
        })
    }

    pub fn project(&self) -> Project {
        self.project.read().expect("project lock poisoned").clone()
    }

    pub fn root(&self) -> PathBuf {
        self.project
            .read()
            .expect("project lock poisoned")
            .root()
            .to_owned()
    }

    /// Topic `project/<id>`.
    pub fn summary(&self, _settings: &Settings) -> RpcResult<ProjectSummary> {
        let project = self.project();
        let stats = self.index.lock().expect("index lock poisoned").stats()?;
        Ok(ProjectSummary {
            id: self.id.clone(),
            root: project.root().display().to_string(),
            devices: daichi_project::devices::resolve_devices(&project.config.devices),
            config: project.config.clone(),
            stats,
            health: self.health(&project),
            runtime: daichi_engine::content_files::on_runtime(&project),
            served: daichi_engine::content_files::served(&project),
        })
    }

    fn health(&self, project: &Project) -> ProjectHealth {
        let checks = self.checks.lock().expect("checks lock poisoned");
        let report = |kind| checks.reports.iter().find(|r| r.kind == kind);
        let count = |kind, severity| {
            report(kind).map_or(0, |r| {
                // Economy and config findings ride along in Refs (docs 17, 18) but aren't
                // missing refs.
                let n = r
                    .issues
                    .iter()
                    .filter(|i| {
                        i.severity == severity
                            && !i.code.starts_with("economy.")
                            && !i.code.starts_with("config.")
                            && !i.code.starts_with("retention.")
                    })
                    .count();
                u32::try_from(n).unwrap_or(0)
            })
        };
        ProjectHealth {
            gate: report(CheckKind::Gate).map(|r| r.status),
            schema_errors: count(CheckKind::Schema, Severity::Error),
            missing_refs: count(CheckKind::Refs, Severity::Error),
            lint_errors: count(CheckKind::Lint, Severity::Error),
            lint_warnings: count(CheckKind::Lint, Severity::Warning),
            proposals: u32::try_from(direction::load_proposals(project).map_or(0, |p| p.len()))
                .unwrap_or(0),
            checked_at: checks.reports.iter().map(|r| r.ran_at).reduce(f64::max),
        }
    }

    /// A topic part's current state (blocking).
    pub fn snapshot(&self, part: &str, settings: &Settings) -> RpcResult<Value> {
        let project = self.project();
        let value = match part {
            "" => serde_json::to_value(self.summary(settings)?),
            "content" => {
                let items = self.index.lock().expect("index lock poisoned").items(&[])?;
                serde_json::to_value(items)
            }
            "missing" => {
                let report = self.index.lock().expect("index lock poisoned").missing()?;
                serde_json::to_value(report)
            }
            "direction" => {
                let index = self.index.lock().expect("index lock poisoned");
                serde_json::to_value(direction::state(&project, &index)?)
            }
            "releases" => serde_json::to_value(releases::load(&project)?),
            "docs" => serde_json::to_value(docs::with_skins(&project)?),
            "checks" => serde_json::to_value(&*self.checks.lock().expect("checks lock poisoned")),
            "kit" => serde_json::to_value(daichi_engine::kit::with_file(&project)?),
            "link" => serde_json::to_value(self.links.state()),
            "edits" => serde_json::to_value(self.edits.state()),
            "hand" => serde_json::to_value(super::hand::load(project.root())),
            "sections" => {
                serde_json::to_value(self.registry.read().expect("registry lock poisoned").all())
            }
            "art" => serde_json::to_value(daichi_engine::art::list(&project)),
            "run" => {
                let registry = self.registry.read().expect("registry lock poisoned");
                serde_json::to_value(daichi_engine::run::state(&project, &registry))
            }
            "characters" => serde_json::to_value(daichi_engine::characters::list(&project)),
            "configs" => serde_json::to_value(self.configs_state()),
            "scenarios" => {
                let running = self
                    .scenario_runs
                    .lock()
                    .expect("scenario runs lock poisoned")
                    .clone();
                let index = self.index.lock().expect("index lock poisoned");
                serde_json::to_value(daichi_engine::scenarios::state(&project, &index, &running)?)
            }
            "retention" => serde_json::to_value(daichi_engine::retention::state(&project)),
            "actions" => serde_json::to_value(daichi_engine::actions::list(&project)),
            "sessions" => serde_json::to_value(daichi_engine::sessions::shown(&project)),
            "cost" => {
                serde_json::to_value(daichi_engine::sessions::cost::report(&project, settings))
            }
            other if other.starts_with("anim/") => {
                let id = &other["anim/".len()..];
                serde_json::to_value(daichi_engine::anim::state(&project, id)?)
            }
            other if other.starts_with("board/") => {
                let key = &other["board/".len()..];
                let dir = daichi_engine::board::dir_of(&project, key)?;
                serde_json::to_value(daichi_engine::board::load(project.root(), &dir))
            }
            other if other.starts_with("session/") => {
                let id = &other["session/".len()..];
                serde_json::to_value(daichi_engine::sessions::transcript::view(&project, id)?)
            }
            "studio" => serde_json::to_value(daichi_engine::studio::list(&project)),
            "pictures" => serde_json::to_value(self.pictures_state()),
            "studioEdits" => serde_json::to_value(daichi_engine::studio::edit::list(&project)),
            "playables" => serde_json::to_value(daichi_engine::studio::playable::list(&project)),
            "studioExports" => serde_json::to_value(super::exports::list(&project)),
            "studioStills" => serde_json::to_value(self.stills_state()),
            "skins" => serde_json::to_value(daichi_engine::skins::list(&project)),
            "intake" => serde_json::to_value(daichi_intake::state(&project)),
            "study" => serde_json::to_value(self.studies.state(&project)),
            "design" => serde_json::to_value(daichi_engine::design::state(&project)),
            "files" => serde_json::to_value(&*self.files.lock().expect("files lock poisoned")),
            "thumbs" => {
                let mut state = daichi_engine::thumbs::state(&project);
                let run = self.thumbs.lock().expect("thumbs lock poisoned");
                state.rendering = run.rendering;
                state.error.clone_from(&run.error);
                serde_json::to_value(state)
            }
            other => {
                return Err(rpc_error(
                    RpcErrorCode::NotFound,
                    format!("unknown topic part {other:?}"),
                ));
            }
        };
        value.map_err(internal)
    }

    /// Marks checks as running (so the UI can show it before they finish).
    pub fn mark_running(&self, kinds: &[CheckKind]) {
        let mut checks = self.checks.lock().expect("checks lock poisoned");
        for kind in kinds {
            if !checks.running.contains(kind) {
                checks.running.push(*kind);
            }
        }
    }

    /// Clears the running mark of checks that stopped without a report.
    pub fn clear_running(&self, kinds: &[CheckKind]) {
        let mut checks = self.checks.lock().expect("checks lock poisoned");
        checks.running.retain(|k| !kinds.contains(k));
    }

    /// Runs free checks (blocking) and stores the results.
    pub fn run_checks(&self, kinds: &[CheckKind], _settings: &Settings) -> RpcResult<ChecksState> {
        let project = self.project();
        let mut reports = Vec::new();
        let mut layouts = None;
        for kind in kinds {
            let (report, lint) = checks::run(
                *kind,
                &project,
                &self.index.lock().expect("index lock poisoned"),
                Duration::from_secs(daichi_engine::settings::GATE_TIMEOUT_SECS),
            )?;
            layouts = lint.or(layouts);
            reports.push(report);
        }
        let mut state = self.checks.lock().expect("checks lock poisoned");
        for report in reports {
            state.reports.retain(|r| r.kind != report.kind);
            state.reports.push(report);
        }
        state
            .reports
            .sort_by_key(|r| CheckKind::FREE.iter().position(|k| *k == r.kind));
        state.running.retain(|k| !kinds.contains(k));
        if let Some(layouts) = layouts {
            state.layouts = layouts;
        }
        Ok(state.clone())
    }

    /// Clears the gate result, which a code change makes stale.
    fn mark_gate_stale(&self) {
        let mut checks = self.checks.lock().expect("checks lock poisoned");
        if let Some(gate) = checks
            .reports
            .iter_mut()
            .find(|r| r.kind == CheckKind::Gate)
        {
            if gate.status != CheckStatus::Skip {
                gate.summary = format!(
                    "{} (code changed since)",
                    gate.summary.trim_end_matches(" (code changed since)")
                );
            }
        }
    }

    /// Before a session's checks: the files it touched are read now, so its writes join the
    /// history and the hand-edit guard sees them even when the watcher hasn't caught up yet (a
    /// busy machine). Returns whether the history or the hand-set values changed.
    pub fn sweep_session(&self, who: &super::hand::Who, touched: &[String]) -> bool {
        let root = self.root();
        let content_prefix = format!("{}/", self.project().config.content);
        let mut parts = BTreeSet::new();
        let mut batch = Batch::default();
        self.observe_outside(
            &root,
            touched,
            &content_prefix,
            Some(who),
            &mut parts,
            &mut batch,
        );
        !parts.is_empty()
    }

    /// Outside changes (an agent, an editor) join the undo history, and hand-set values in the
    /// files are read again: a running session that changed one leaves a conflict (doc 25).
    fn observe_outside(
        &self,
        root: &Path,
        rels: &[String],
        content_prefix: &str,
        who: Option<&super::hand::Who>,
        parts: &mut BTreeSet<&'static str>,
        batch: &mut Batch,
    ) {
        let source = if who.is_some() { "agent" } else { "disk" };
        let hand = super::hand::load(root);
        for rel in rels {
            let text = std::fs::read_to_string(root.join(rel)).ok();
            let name = content_name(rel, content_prefix);
            let key = name.as_deref().unwrap_or(rel);
            let own = text.as_deref().is_some_and(|t| self.edits.is_own(key, t));
            if let Some(file) = &name {
                if super::edits::is_editable(file)
                    && self.edits.observe_disk(file, text.as_deref(), source)
                {
                    parts.insert("edits");
                }
            } else if is_code(rel) && self.edits.observe_code(rel, text.as_deref(), source) {
                parts.insert("edits");
            }
            // A content file with unsaved Daichi edits is about to be overwritten by them.
            if super::hand::has_file(&hand, rel) && !self.edits.is_dirty(key) {
                let (conflicts, changed) =
                    super::hand::observe(root, rel, text.as_deref(), who.filter(|_| !own));
                if changed {
                    parts.insert("hand");
                }
                batch.conflicts.extend(conflicts);
            }
        }
    }

    /// Applies one batch of file changes (blocking), in order (doc 25 Part E): classify,
    /// update the model (config, sections, edit history, hand-set values, index), run the free
    /// checks. `who` is the running session the change is put down to, if any. The caller
    /// publishes the parts and applies the batch to running games.
    #[allow(clippy::too_many_lines)]
    pub fn apply_changes(
        &self,
        paths: &[PathBuf],
        settings: &Settings,
        who: Option<&super::hand::Who>,
    ) -> RpcResult<Batch> {
        let root = self.root();
        let mut rels: Vec<String> = paths
            .iter()
            .filter_map(|p| daichi_project::fsutil::relative_slash(&root, p))
            .filter(|rel| relevant(rel))
            .collect();
        let mut batch = Batch::default();
        // Daichi's own list of hand-set values: only its topic changes.
        let hand_file = format!(".daichi/{}", super::hand::FILE);
        if rels.contains(&hand_file) {
            batch.parts.insert("hand");
            rels.retain(|r| *r != hand_file);
        }
        if rels.is_empty() {
            return Ok(batch);
        }
        batch.big = rels.len() > BIG_BATCH;
        let project = self.project();
        let content = project.config.content.clone();
        let content_prefix = format!("{content}/");
        let served = daichi_engine::content_files::served(&project);
        for rel in &rels {
            if let Some(file) = content_name(rel, &content_prefix) {
                batch.content.push(file);
            } else if is_code(rel) && !rel.starts_with(".daichi/") {
                batch.code.push(rel.clone());
            } else if let Some(name) = rel.strip_prefix(&served)
                && let Some(kind) = daichi_index::asset_kind(name)
            {
                batch.assets.push((kind.as_str(), name.to_owned()));
            }
        }
        let mut parts = BTreeSet::new();

        if rels.iter().any(|r| r == ".daichi/project.json") {
            let mut project = self.project.write().expect("project lock poisoned");
            if let Err(err) = project.reload() {
                tracing::warn!(%err, "project.json is unreadable; keeping the last good config");
            } else if project.config.content != content {
                let new_content = project.config.content.clone();
                drop(project);
                self.index
                    .lock()
                    .expect("index lock poisoned")
                    .set_content_dir(&new_content)?;
            }
            parts.extend(["", "content", "missing", "kit"]);
        }
        if rels.iter().any(|r| r.starts_with(".daichi/sections/")) {
            *self.registry.write().expect("registry lock poisoned") =
                Registry::load(&self.project());
            parts.extend(["sections", "run"]);
        }
        if rels.iter().any(|r| {
            r.starts_with(".daichi/adapters/")
                || r.starts_with(&format!("{content}/ops/"))
                || daichi_project::classify_owned(r).is_some_and(|f| {
                    use daichi_project::ContentKind as K;
                    matches!(f.kind, K::Catalog | K::SplitTests)
                })
        }) {
            parts.insert("run");
        }

        self.observe_outside(&root, &rels, &content_prefix, who, &mut parts, &mut batch);

        let (changes, caps_changed) = {
            let mut index = self.index.lock().expect("index lock poisoned");
            let before = index.capabilities().unwrap_or_default();
            // Look at the changed paths; walk everything only for a big batch.
            let changes = if batch.big {
                index.refresh()?
            } else {
                index.refresh_paths(&rels)?
            };
            let differ = !changes.is_empty() && index.capabilities().unwrap_or_default() != before;
            (changes, differ)
        };
        if caps_changed {
            // Build's Capabilities row compares the code's device features with the targets.
            parts.insert("build");
        }
        let touched_content = !batch.content.is_empty();
        let touched_code = changes
            .paths()
            .any(|p| !p.starts_with(&content_prefix) && !p.starts_with(".daichi/") && is_code(p));
        if !changes.is_empty() {
            // Directions say which recipes a built file names.
            parts.extend(["", "content", "missing", "scenarios", "direction"]);
        }
        parts.extend(folder_parts(&rels, &content));
        if !batch.content.is_empty() {
            let index = self.index.lock().expect("index lock poisoned");
            batch.dependents = dependents(&index, &batch.content);
        }

        let touched_sections = rels.iter().any(|r| r.starts_with(".daichi/sections/"));
        if touched_content || touched_code || touched_sections || parts.contains("") {
            let mut kinds = vec![CheckKind::Refs];
            if touched_content || rels.iter().any(|r| r.starts_with(".daichi/")) {
                kinds.extend([CheckKind::Schema, CheckKind::Lint]);
            }
            if touched_code {
                self.mark_gate_stale();
                // Adapters import game code: their hash (and cached results) may have changed.
                parts.insert("run");
            }
            self.run_checks(&kinds, settings)?;
            // Config issues and scenarios (from the index) ride on the checks (doc 18).
            parts.extend(["checks", "", "configs"]);
        }
        batch.parts.extend(parts);
        Ok(batch)
    }

    /// Starts watching the project folder. Events are coalesced and handed to the daemon.
    pub fn watch(self: &Arc<Self>, daemon: &Arc<Daemon>) -> RpcResult<()> {
        let root = self.root();
        let (tx, mut rx) = mpsc::unbounded_channel::<Vec<PathBuf>>();
        let root_for_events = root.clone();
        // No file-id cache: it stats every file under each watched folder up front (seconds for a
        // big `.daichi/reference/`), and only the changed paths matter here, as on Linux.
        let handler = move |result: DebounceEventResult| {
            let Ok(events) = result else { return };
            let paths: Vec<PathBuf> = events
                .into_iter()
                // Reads are not changes: notify reports `open`s as access events, and the checks
                // open project files, so passing them on re-runs the checks forever.
                .filter(|e| !matches!(e.event.kind, EventKind::Access(_)))
                .flat_map(|e| e.event.paths)
                .filter(|p| {
                    daichi_project::fsutil::relative_slash(&root_for_events, p)
                        .is_some_and(|r| relevant(&r))
                })
                .collect();
            let paths = collapse_reference(&root_for_events, paths);
            if !paths.is_empty() {
                let _ = tx.send(paths);
            }
        };
        let mut debouncer = new_debouncer_opt::<_, RecommendedWatcher, _>(
            DEBOUNCE,
            None,
            handler,
            NoCache,
            notify::Config::default(),
        )
        .map_err(internal)?;

        debouncer
            .watch(&root, RecursiveMode::NonRecursive)
            .map_err(internal)?;
        for entry in std::fs::read_dir(&root).map_err(internal)?.flatten() {
            let path = entry.path();
            let name = entry.file_name();
            if path.is_dir() && !UNWATCHED.contains(&name.to_str().unwrap_or_default()) {
                if let Err(err) = watch_folder(&mut debouncer, &root, &path) {
                    tracing::warn!(%err, path = %path.display(), "cannot watch folder");
                }
            }
        }
        *self.watcher.lock().expect("watcher lock poisoned") = Some(debouncer);

        let handle = Arc::clone(self);
        let daemon = Arc::clone(daemon);
        tokio::spawn(async move {
            while let Some(mut paths) = rx.recv().await {
                while let Ok(more) = rx.try_recv() {
                    paths.extend(more);
                }
                paths.sort();
                paths.dedup();
                let mut paths = collapse_reference(&handle.root(), paths);
                let found = handle.watch_new_dirs(&paths);
                paths.extend(found);
                daemon.on_files_changed(&handle, paths).await;
            }
        });
        Ok(())
    }

    /// New folders at the top or in `.daichi/` get a watch (see [`watch_folder`]). Files written
    /// into one before its watch began sent no event of their own, so they are returned to be
    /// handled as changed.
    fn watch_new_dirs(&self, paths: &[PathBuf]) -> Vec<PathBuf> {
        let root = self.root();
        let daichi = root.join(".daichi");
        let mut watcher = self.watcher.lock().expect("watcher lock poisoned");
        let Some(debouncer) = watcher.as_mut() else {
            return Vec::new();
        };
        let mut found = Vec::new();
        for path in paths {
            let parent = path.parent();
            if (parent == Some(root.as_path()) || parent == Some(daichi.as_path())) && path.is_dir()
            {
                let name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or_default();
                if !UNWATCHED.contains(&name) && watch_folder(debouncer, &root, path).is_ok() {
                    found.extend(
                        daichi_project::fsutil::files_under(path, |d| UNWATCHED.contains(&d))
                            .into_iter()
                            .filter(|f| {
                                daichi_project::fsutil::relative_slash(&root, f)
                                    .is_some_and(|r| relevant(&r))
                            }),
                    );
                }
            }
        }
        found
    }

    /// Layouts whose thumbnails a change makes stale: `Some([])` for all (the kit changed),
    /// `Some(ids)` for changed screens, `None` when no tile changes.
    pub fn thumbs_affected(&self, paths: &[PathBuf]) -> Option<Vec<String>> {
        let project = self.project();
        let content = project.content_dir();
        let mut ids = Vec::new();
        for path in paths {
            let Some(rel) = daichi_project::fsutil::relative_slash(&content, path) else {
                // One of the game's own content files (doc 30).
                use daichi_project::ContentKind as K;
                let owned = project
                    .relative(path)
                    .and_then(|rel| daichi_project::classify_owned(&rel));
                let rel = project.relative(path).unwrap_or_default();
                if let Some(id) = daichi_index::scene_file_id(&rel) {
                    ids.push(format!("scene~{id}"));
                }
                match owned.map(|f| (f.kind, f.id)) {
                    Some((kind, _)) if kind.is_kit() => return Some(Vec::new()),
                    Some((K::Actor, Some(id))) => ids.push(format!("actor~{id}")),
                    Some((K::Scene, Some(id))) => ids.push(format!("scene~{id}")),
                    Some((K::Layout, Some(id))) => ids.push(id),
                    _ => {}
                }
                continue;
            };
            if rel.starts_with("kit/") {
                return Some(Vec::new());
            }
            // Actor and scene tiles in Play's content browser.
            if let Some(id) = rel
                .strip_prefix("actors/")
                .and_then(|f| f.strip_suffix(".actor.json"))
            {
                ids.push(format!("actor~{id}"));
            }
            if let Some(id) = rel
                .strip_prefix("scenes/")
                .and_then(|f| f.strip_suffix(".scene.json"))
            {
                ids.push(format!("scene~{id}"));
            }
            if let Some(file) = rel.strip_prefix("ui/") {
                if let Some(id) = file
                    .strip_suffix(".layout.json")
                    .or_else(|| file.strip_suffix(".states.json"))
                {
                    ids.push(id.to_owned());
                }
            }
        }
        ids.sort();
        ids.dedup();
        (!ids.is_empty()).then_some(ids)
    }

    pub fn stop_watching(&self) {
        self.rig_jobs.lock().expect("rig jobs").close();
        self.watcher.lock().expect("watcher lock poisoned").take();
    }
}

/// Topic parts a change to these folders re-publishes (content and code are handled by the
/// caller, with the index).
fn folder_parts(rels: &[String], content: &str) -> BTreeSet<&'static str> {
    let mut parts = BTreeSet::new();
    let any = |prefix: &str| rels.iter().any(|r| r.starts_with(prefix));
    if any(".daichi/direction/") {
        // The Done card's items show on every task; Lock's progress shows on Start.
        parts.extend(["direction", "", "releases", "intake"]);
    }
    if any(".daichi/releases/") || rels.iter().any(|r| r == ".daichi/roadmap.json") {
        // Start knows when the game is planned; Design's doc cards show what a release built.
        parts.extend(["releases", "intake"]);
    }
    if any("docs/") {
        // Decided docs settle intake areas; a changed one shows "Docs changed since the plan";
        // the brief carries the v0.1 mark Retention shows.
        parts.extend(["docs", "intake", "releases", "retention"]);
    }
    if any(".daichi/reference/") {
        // Design's board task and options name the references.
        parts.extend(["intake", "design"]);
    }
    if any(".daichi/design/") {
        // The design board, and what the docs were written from.
        parts.insert("design");
    }
    if any(".daichi/art/") {
        parts.insert("art");
    }
    if any(".daichi/tests/") {
        parts.insert("tests");
    }
    if any(".daichi/actions/") {
        parts.insert("actions");
    }
    if any(".daichi/takes/") || any(".daichi/scenarios/") {
        parts.insert("scenarios");
    }
    // package.json names the build script the Ready card shows.
    if any(".daichi/build/") || rels.iter().any(|r| r == "package.json") {
        parts.insert("build");
        parts.insert("publish");
    }
    if any(".daichi/adapters/") || any(".github/") || any(".daichi/releases/") {
        parts.insert("publish");
    }
    if any(".daichi/studio/") {
        parts.extend(["studio", "playables", "studioEdits"]);
    }
    if any(".daichi/skins/") {
        // Docs lists each skin's doc.
        parts.extend(["skins", "docs"]);
    }
    if rels
        .iter()
        .any(|r| r.starts_with(".daichi/characters/") && !super::anim::rig_work(r))
        || any(&format!("{content}/characters/"))
        || rels.iter().any(|r| {
            daichi_project::classify_owned(r)
                .is_some_and(|f| f.kind == daichi_project::ContentKind::Rig)
        })
    {
        parts.insert("characters");
    }
    if any(&format!("{content}/kit/"))
        || rels
            .iter()
            .any(|r| daichi_project::classify_owned(r).is_some_and(|f| f.kind.is_kit()))
    {
        parts.insert("kit");
    }
    if any(".daichi/config/") {
        parts.insert("configs");
    }
    if any(&format!("{}/", daichi_project::content::RETENTION_DIR))
        || rels.iter().any(|r| r == ".daichi/retention.json")
        || rels.iter().any(|r| {
            daichi_project::classify_owned(r)
                .is_some_and(|f| f.kind == daichi_project::ContentKind::SplitTests)
        })
    {
        parts.insert("retention");
    }
    parts
}

/// Watches `path`, a folder at the project's top or in its `.daichi/`, with everything in it.
/// `.daichi/` itself is watched alone and its folders one by one, all but `local/`: agents write
/// hundreds of thousands of work files there (a night of testing), which no view takes from the
/// watcher, and watching them kept the watcher busy for nothing.
fn watch_folder(
    debouncer: &mut Debouncer<RecommendedWatcher, NoCache>,
    root: &Path,
    path: &Path,
) -> notify::Result<()> {
    let daichi = root.join(".daichi");
    if path == daichi.join("local") {
        return Ok(());
    }
    if path != daichi {
        return debouncer.watch(path, RecursiveMode::Recursive);
    }
    debouncer.watch(path, RecursiveMode::NonRecursive)?;
    for entry in std::fs::read_dir(path)
        .map_err(notify::Error::io)?
        .flatten()
    {
        let child = entry.path();
        if child.is_dir()
            && let Err(err) = watch_folder(debouncer, root, &child)
        {
            tracing::warn!(%err, path = %child.display(), "cannot watch folder");
        }
    }
    Ok(())
}

/// A Study import writes up to hundreds of thousands of files under `.daichi/reference/`; only
/// which source changed matters (Study finds that game again; Design and Start refresh), so one
/// path stands for each source's folder.
fn collapse_reference(root: &Path, paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let reference = root.join(".daichi/reference");
    let mut seen = BTreeSet::new();
    paths
        .into_iter()
        .filter(|p| {
            let Ok(inner) = p.strip_prefix(&reference) else {
                return true;
            };
            seen.insert(inner.components().next().map(|c| c.as_os_str().to_owned()))
        })
        .collect()
}

/// The sources whose folders changed (`.daichi/reference/<id>/…`).
fn reference_ids(rels: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = rels
        .iter()
        .filter_map(|r| r.strip_prefix(".daichi/reference/"))
        .filter_map(|r| r.split('/').next())
        .filter(|id| !id.is_empty() && !id.starts_with('.'))
        .map(str::to_owned)
        .collect();
    ids.dedup();
    ids
}

fn relevant(rel: &str) -> bool {
    !(rel.is_empty()
        || rel.starts_with(".daichi/local")
        || rel.starts_with(".git/")
        || rel.contains("node_modules/")
        || rel.ends_with(".daichi-tmp")
        || rel
            .split('/')
            .next_back()
            .is_some_and(|n| n.ends_with('~') || n.starts_with(".#")))
}

/// Content that uses the changed files (relative to the content folder), directly or through
/// other content: an actor used by an actor used by a scene names both.
/// The name edits and the live link use for a changed content file: its path in the content
/// folder, or, for one of the game's own content files (doc 30), `/` and its path from the root.
fn content_name(rel: &str, content_prefix: &str) -> Option<String> {
    if let Some(inner) = rel.strip_prefix(content_prefix) {
        return Some(inner.to_owned());
    }
    daichi_project::classify_owned(rel).map(|_| format!("/{rel}"))
}

fn dependents(index: &Index, files: &[String]) -> Vec<String> {
    let mut queue: Vec<String> = files
        .iter()
        .filter_map(|f| daichi_project::classify_file(f))
        .filter_map(|c| {
            use daichi_project::ContentKind as K;
            let kind = match c.kind {
                K::Layout => "ui",
                K::Component => "component",
                K::Actor => "actor",
                K::Scene => "scene",
                K::Character => "character",
                _ => return None,
            };
            Some(format!("{kind}:{}", c.id?))
        })
        .collect();
    let mut seen: BTreeSet<String> = queue.iter().cloned().collect();
    let mut out = Vec::new();
    while let Some(key) = queue.pop() {
        for usage in index.uses(&key).unwrap_or_default() {
            if let Some(from) = usage
                .from_ref
                .filter(|_| usage.source == daichi_index::RefSource::Content)
            {
                if seen.insert(from.clone()) {
                    out.push(from.clone());
                    queue.push(from);
                }
            }
        }
        if seen.len() > 500 {
            break;
        }
    }
    out.sort();
    out
}

fn is_code(path: &str) -> bool {
    [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts"]
        .iter()
        .any(|e| path.ends_with(e))
}

impl Daemon {
    /// Called by a project's watcher with the changed paths.
    pub(crate) async fn on_files_changed(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        paths: Vec<PathBuf>,
    ) {
        let settings = self.settings();
        let stale_thumbs = handle.thumbs_affected(&paths);
        // Rigged characters whose folder changed (doc 19): their `anim/<id>` topic parts.
        let root = handle.root();
        let rels: Vec<String> = paths
            .iter()
            .filter_map(|p| daichi_project::fsutil::relative_slash(&root, p))
            .filter(|rel| relevant(rel))
            .collect();
        // Deleted pictures (or folders) take their small previews with them.
        let gone: Vec<String> = rels
            .iter()
            .filter(|rel| !root.join(rel.as_str()).exists())
            .cloned()
            .collect();
        if !gone.is_empty() {
            let project = handle.project();
            tokio::task::spawn_blocking(move || {
                for rel in &gone {
                    daichi_engine::previews::forget(&project, rel);
                }
            });
        }
        if !rels.is_empty() {
            let now = daichi_engine::util::now_ms();
            let mut files = handle.files.lock().expect("files lock poisoned");
            for rel in &rels {
                if root.join(rel).exists() {
                    files.versions.insert(rel.clone(), now);
                } else {
                    files.versions.remove(rel);
                }
            }
        }
        self.study_changed(handle, &reference_ids(&rels));
        let anim = super::anim::anim_parts(&rels, &handle.project().config.content);
        super::anim::schedule(handle, &rels);
        // A running agent's write is its own (doc 25 Part D: the hand-edit guard).
        let who = self.sessions.agent_for(&handle.id, &rels);
        if let Some(id) = self.sessions.note_writes(handle, &rels) {
            self.publish_session(&handle.id, &id);
        }
        let h = Arc::clone(handle);
        let batch =
            tokio::task::spawn_blocking(move || h.apply_changes(&paths, &settings, who.as_ref()))
                .await;
        if !anim.is_empty() {
            let anim: Vec<&str> = anim.iter().map(String::as_str).collect();
            self.publish_parts(handle, &anim).await;
        }
        // A session's board changed (the agent writes its files): its `board/<id>` part.
        let boards: BTreeSet<String> = rels
            .iter()
            .filter_map(|r| {
                daichi_engine::board::session_of(r)
                    .map(str::to_owned)
                    .or_else(|| daichi_engine::recipes::board_of(r))
            })
            .map(|id| format!("board/{id}"))
            .collect();
        if !boards.is_empty() {
            let boards: Vec<&str> = boards.iter().map(String::as_str).collect();
            self.publish_parts(handle, &boards).await;
        }
        // Re-render the gallery tiles a change affects, on the devices already rendered.
        if let Some(layouts) = stale_thumbs {
            let topic = format!("project/{}/thumbs", handle.id);
            if self.hub.is_watched(&topic) {
                let project = handle.project();
                let devices = daichi_engine::thumbs::rendered_devices(&project);
                if !devices.is_empty() && daichi_engine::show::capture::dev_server_up(&project) {
                    self.render_thumbs(handle, layouts, devices).await;
                }
            }
        }
        if !rels.is_empty() {
            self.publish_parts(handle, &["files"]).await;
        }
        match batch {
            Ok(Ok(mut batch)) => {
                // Test runs change with each note a testing agent writes, and each snapshot
                // reads every run.
                if batch.parts.remove("tests") {
                    self.publish_soon(handle, &["tests"], TESTS_EVERY);
                }
                let parts: Vec<&str> = batch.parts.iter().copied().collect();
                if !parts.is_empty() {
                    self.publish_parts(handle, &parts).await;
                }
                self.apply_to_games(handle, &batch).await;
                if parts.contains(&"retention") {
                    Box::pin(self.retention_drive(handle)).await;
                }
            }
            Ok(Err(err)) => tracing::warn!(err = err.message, "applying file changes failed"),
            Err(err) => tracing::warn!(%err, "file change task panicked"),
        }
    }

    /// The last step of a batch (doc 25 Part E): running games. Content reaches them through
    /// the Vite plugin and is applied in place (they report the level, `applied`); a big batch
    /// reloads them once; changed assets reload under the same key.
    async fn apply_to_games(self: &Arc<Self>, handle: &Arc<ProjectHandle>, batch: &Batch) {
        if batch.content.is_empty() && batch.code.is_empty() && batch.assets.is_empty() {
            return;
        }
        if batch.big {
            handle
                .links
                .send(None, &serde_json::json!({ "type": "reload-page" }));
        } else if !batch.assets.is_empty() {
            let files: Vec<Value> = batch
                .assets
                .iter()
                .map(|(kind, path)| serde_json::json!({ "kind": kind, "path": path }))
                .collect();
            handle.links.send(
                None,
                &serde_json::json!({ "type": "asset", "files": files }),
            );
        }
        handle.links.set_batch(super::link::ChangeBatch {
            content: batch.content.clone(),
            code: batch.code.clone(),
            assets: batch.assets.iter().map(|(_, p)| p.clone()).collect(),
            dependents: batch.dependents.clone(),
            reloaded: batch.big,
            at: daichi_engine::util::now_ms(),
        });
        self.publish_parts(handle, &["link"]).await;
    }
}
