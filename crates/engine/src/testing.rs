//! Testing (plan `docs/plans/testing-tab.md`): agents play the game overnight, the user fixes in
//! the morning. Daichi starts the agents and shows what they saved; the agents do the testing.
//!
//! A run is a folder, `.daichi/tests/<run>/`: `run.md` (what the user asked), `tests/*.md` (one per
//! test, written by the plan agent), `found/*.md` with their pictures (one per problem, written
//! by the play agents) and `fixes/*.md` (the fix plan: one per fix, written by the sort agent, which
//! also marks each problem a real bug, meant to be, couldn't repeat or needs you). Daichi reads them
//! as they are; where a test or a fix stands comes from its sessions, found by their `item`
//! (`test:<run>/<test>`, `test:<run>/fixes/<fix>`).

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use daichi_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::{Error, Result};
use crate::sessions::{self, SessionRecord, SessionStatus};
use crate::util;

/// The testing section (`sections/testing/`) and its four jobs.
pub const SECTION: &str = "testing";
pub const PLAN_JOB: &str = "plan";
pub const PLAY_JOB: &str = "play";
/// Plan the fixes: sort what was found and write the fix plan.
pub const SORT_JOB: &str = "sort";
pub const FIX_JOB: &str = "fix";

/// How a problem is sorted (`sorted:`): the only one fix agents fix.
pub const BUG: &str = "bug";
/// Sorted as working the way the game means it to.
pub const MEANT: &str = "meant to be";

/// Where every run is (`.daichi/tests/`).
#[must_use]
pub fn dir(project: &Project) -> PathBuf {
    project.meta_dir().join("tests")
}

/// The chat item of a run's plan session (`test:<run>`).
#[must_use]
pub fn run_item(run: &str) -> String {
    format!("test:{run}")
}

/// The chat item of a test's play session (`test:<run>/<test>`).
#[must_use]
pub fn test_item(run: &str, test: &str) -> String {
    format!("test:{run}/{test}")
}

/// The chat item of a run's sort session (`test:<run>/fixes`).
#[must_use]
pub fn sort_item(run: &str) -> String {
    format!("test:{run}/fixes")
}

/// The chat item of a fix's session (`test:<run>/fixes/<fix>`).
#[must_use]
pub fn fix_item(run: &str, fix: &str) -> String {
    format!("test:{run}/fixes/{fix}")
}

// ---------------------------------------------------------------------------------------------
// The topic

/// Topic `project/<id>/tests`: every run, newest first.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TestsState {
    pub runs: Vec<TestRun>,
}

/// One test run (`.daichi/tests/<id>/`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, optional_fields)]
pub struct TestRun {
    /// The folder's name: `2026-12-17-1`.
    pub id: String,
    /// The plan agent's short name for it (`title:` in `run.md`), once it wrote one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    /// What the user asked.
    pub ask: String,
    /// The newest plan session.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plan: Option<TestSession>,
    /// The tests, in file order (top to bottom is the order they play).
    pub tests: Vec<TestCase>,
    /// Every problem found, in file order.
    pub found: Vec<Found>,
    /// The newest sort session (Plan the fixes).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sort: Option<TestSession>,
    /// The fix plan, in the order the fixes go (file order).
    pub fixes: Vec<Fix>,
    /// What Daichi is doing with it now (the daemon fills it in).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub going: Option<Going>,
    /// Why its last round ended before the tests did (an agent could not start).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stopped: Option<String>,
    /// Spent by every session of the run.
    pub cost: f64,
}

/// A round Daichi is running: which job, and how many at a time.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Going {
    /// `play` or `fix`.
    pub job: String,
    /// How many at a time (fix is always 1).
    pub parallel: u8,
    /// Paused: nothing new starts, and the agents Pause stopped carry on when the user resumes.
    pub paused: bool,
}

/// A session of a run (its plan, a test's play, its sort, a fix).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TestSession {
    pub session: String,
    pub status: SessionStatus,
    /// Unix ms.
    pub started: f64,
}

/// One test (`tests/<id>.md`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, optional_fields)]
pub struct TestCase {
    /// The file's name without `.md`: `02-shop-small-phone`.
    pub id: String,
    /// Project-relative.
    pub file: String,
    pub title: String,
    /// What it looks for: Bugs, Looks, Feel, First-time player… (empty when not said).
    pub goal: String,
    /// The Scenario it starts at.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scenario: Option<String>,
    /// What it covers.
    pub text: String,
    /// What the play agent wrote when it was done (`## Notes`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    /// The newest play session.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play: Option<TestSession>,
}

/// One problem a play agent found (`found/<id>.md`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, optional_fields)]
pub struct Found {
    /// The file's name without `.md`.
    pub id: String,
    /// Project-relative.
    pub file: String,
    pub title: String,
    /// The test that found it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub test: Option<String>,
    /// What kind of problem: Text spilling, Wrong number…
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    /// Where it shows: `Shop · small phone`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub place: Option<String>,
    /// How sure the agent is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sure: Option<String>,
    /// Its picture, project-relative.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<String>,
    /// `open`, `fixed` or `still there` (as the agent wrote it).
    pub status: String,
    /// What went wrong.
    pub text: String,
    /// The steps to see it (`## Steps`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub steps: Option<String>,
    /// How the sort agent (or the user) sorted it: `bug`, `meant to be`, `couldn't repeat` or
    /// `needs you`; none until it is sorted.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sorted: Option<String>,
    /// Why it is sorted so (for `needs you`, the question for the user).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
    /// The fix it belongs to (a file name in `fixes/` without `.md`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fix: Option<String>,
    /// The user sorted it (`decided: you`): it stays as they said.
    pub decided: bool,
}

impl Found {
    /// Not fixed yet: open, still there, or anything else the agent wrote.
    #[must_use]
    pub fn unfixed(&self) -> bool {
        !self.status.trim().eq_ignore_ascii_case("fixed")
    }

    /// Sorted as a real bug and not fixed yet: what a fix agent fixes.
    #[must_use]
    pub fn to_fix(&self) -> bool {
        self.unfixed()
            && self
                .sorted
                .as_deref()
                .is_some_and(|s| s.trim().eq_ignore_ascii_case(BUG))
    }
}

/// One fix of the fix plan (`fixes/<id>.md`): which problems it fixes (theirs `fix:`), what it
/// follows in the game plan, what else it could change and which tests to play again after it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, optional_fields)]
pub struct Fix {
    /// The file's name without `.md`: `01-boss-phase-two`.
    pub id: String,
    /// Project-relative.
    pub file: String,
    pub title: String,
    /// What it follows in the game plan, in its words.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub follows: Option<String>,
    /// What else it could change.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub careful: Option<String>,
    /// The tests to play again after it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retest: Option<String>,
    /// The part of the game it changes, named by the sort agent: fixes in one lane go one after
    /// another, in order; fixes in different lanes touch different things and can go at once.
    /// Fixes without one share a lane.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lane: Option<String>,
    /// What to change and why.
    pub text: String,
    /// What the fix agent wrote when it was done (`## Notes`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    /// The newest fix session.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session: Option<TestSession>,
}

impl TestRun {
    /// The problems a test found.
    pub fn found_by<'a>(&'a self, test: &'a str) -> impl Iterator<Item = &'a Found> + 'a {
        self.found
            .iter()
            .filter(move |f| f.test.as_deref() == Some(test))
    }
}

/// Every run, newest first.
#[must_use]
pub fn state(project: &Project) -> TestsState {
    let records: Vec<SessionRecord> = sessions::list(project)
        .into_iter()
        .filter(|r| r.section == SECTION)
        .collect();
    let mut ids: Vec<String> = std::fs::read_dir(dir(project))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_dir())
        .filter_map(|e| e.file_name().to_str().map(str::to_owned))
        .filter(|n| !n.starts_with('.'))
        .collect();
    ids.sort_by_key(|id| std::cmp::Reverse(run_order(id)));
    TestsState {
        runs: ids
            .iter()
            .map(|id| read_run(project, id, &records))
            .collect(),
    }
}

/// One run, if its folder is there.
#[must_use]
pub fn run(project: &Project, id: &str) -> Option<TestRun> {
    if !valid_id(id) || !dir(project).join(id).is_dir() {
        return None;
    }
    let records: Vec<SessionRecord> = sessions::list(project)
        .into_iter()
        .filter(|r| r.section == SECTION)
        .collect();
    Some(read_run(project, id, &records))
}

/// `2026-12-17-10` sorts after `2026-12-17-9`.
fn run_order(id: &str) -> (String, u64) {
    match id.rsplit_once('-') {
        Some((day, n)) if n.chars().all(|c| c.is_ascii_digit()) => {
            (day.to_owned(), n.parse().unwrap_or(0))
        }
        _ => (id.to_owned(), 0),
    }
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && !id.starts_with('.') && !id.contains(['/', '\\'])
}

fn read_run(project: &Project, id: &str, records: &[SessionRecord]) -> TestRun {
    let root = dir(project).join(id);
    let rel = |p: &Path| {
        p.strip_prefix(project.root())
            .unwrap_or(p)
            .to_string_lossy()
            .replace('\\', "/")
    };
    let asked = std::fs::read_to_string(root.join("run.md")).unwrap_or_default();
    let (fields, ask) = read_md(&asked);
    let ask = ask.trim().to_owned();
    let title = fields.get("title").cloned().filter(|t| !t.is_empty());

    let newest = |item: &str, job: &str| {
        records
            .iter()
            .find(|r| !r.removed && r.job == job && r.item.as_deref() == Some(item))
            .map(|r| TestSession {
                session: r.id.clone(),
                status: r.status,
                started: r.started,
            })
    };

    let tests = md_files(&root.join("tests"))
        .into_iter()
        .map(|(stem, path, text)| {
            let (fields, body) = read_md(&text);
            let (what, notes) = split_at_heading(body, "notes");
            let item = test_item(id, &stem);
            TestCase {
                title: fields.get("title").cloned().unwrap_or_else(|| stem.clone()),
                goal: fields.get("goal").cloned().unwrap_or_default(),
                scenario: fields.get("scenario").cloned().filter(|s| !s.is_empty()),
                text: what.to_owned(),
                notes: notes.map(str::to_owned),
                play: newest(&item, PLAY_JOB),
                file: rel(&path),
                id: stem,
            }
        })
        .collect();

    let found_dir = root.join("found");
    let found = md_files(&found_dir)
        .into_iter()
        .map(|(stem, path, text)| {
            let (fields, body) = read_md(&text);
            let (what, steps) = split_at_heading(body, "steps");
            let picture = picture_of(project, &root, &found_dir, &stem, fields.get("picture"));
            let get = |k: &str| fields.get(k).cloned().filter(|v| !v.is_empty());
            Found {
                title: get("title").unwrap_or_else(|| stem.clone()),
                test: get("test"),
                kind: get("kind"),
                place: get("where"),
                sure: get("sure"),
                picture: picture.map(|p| rel(&p)),
                status: get("status").unwrap_or_else(|| "open".to_owned()),
                text: what.to_owned(),
                steps: steps.map(str::to_owned),
                sorted: get("sorted"),
                why: get("why"),
                fix: get("fix"),
                decided: get("decided").is_some_and(|d| d.eq_ignore_ascii_case("you")),
                file: rel(&path),
                id: stem,
            }
        })
        .collect();

    let fixes = read_fixes(&root, id, &rel, &newest);

    let prefix = format!("{}/", run_item(id));
    let cost = records
        .iter()
        .filter(|r| {
            r.item
                .as_deref()
                .is_some_and(|i| i == run_item(id) || i.starts_with(&prefix))
        })
        .map(|r| r.cost)
        .sum();

    TestRun {
        plan: newest(&run_item(id), PLAN_JOB),
        id: id.to_owned(),
        title,
        ask,
        tests,
        found,
        sort: newest(&sort_item(id), SORT_JOB),
        fixes,
        going: None,
        stopped: None,
        cost,
    }
}

/// The fix plan (`fixes/*.md`), with each fix's newest session.
fn read_fixes(
    root: &Path,
    id: &str,
    rel: &dyn Fn(&Path) -> String,
    newest: &dyn Fn(&str, &str) -> Option<TestSession>,
) -> Vec<Fix> {
    md_files(&root.join("fixes"))
        .into_iter()
        .map(|(stem, path, text)| {
            let (fields, body) = read_md(&text);
            let (what, notes) = split_at_heading(body, "notes");
            let get = |k: &str| fields.get(k).cloned().filter(|v| !v.is_empty());
            Fix {
                title: get("title").unwrap_or_else(|| stem.clone()),
                follows: get("follows"),
                careful: get("careful"),
                retest: get("retest"),
                lane: get("lane"),
                text: what.to_owned(),
                notes: notes.map(str::to_owned),
                session: newest(&fix_item(id, &stem), FIX_JOB),
                file: rel(&path),
                id: stem,
            }
        })
        .collect()
}

/// The `.md` files of a folder, by name: `(stem, path, text)`.
fn md_files(dir: &Path) -> Vec<(String, PathBuf, String)> {
    let mut out: Vec<(String, PathBuf, String)> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e == "md") && p.is_file())
        .filter_map(|p| {
            let stem = p.file_stem()?.to_str()?.to_owned();
            let text = std::fs::read_to_string(&p).ok()?;
            Some((stem, p, text))
        })
        .collect();
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

/// The frontmatter's plain values (keys lower case) and the body. A file whose frontmatter can't
/// be read shows whole, as its text.
fn read_md(text: &str) -> (BTreeMap<String, String>, &str) {
    let (Some(yaml), body) = util::split_frontmatter(text) else {
        return (BTreeMap::new(), text);
    };
    let Ok(map) = serde_norway::from_str::<BTreeMap<String, serde_norway::Value>>(yaml) else {
        return (BTreeMap::new(), text);
    };
    let fields = map
        .into_iter()
        .filter_map(|(k, v)| {
            let v = match v {
                serde_norway::Value::String(s) => s,
                serde_norway::Value::Number(n) => n.to_string(),
                serde_norway::Value::Bool(b) => b.to_string(),
                _ => return None,
            };
            Some((k.to_lowercase(), v.trim().to_owned()))
        })
        .collect();
    (fields, body)
}

/// Splits a body at its `## <heading>` line (any case): the text before, and what is under it.
fn split_at_heading<'a>(body: &'a str, heading: &str) -> (&'a str, Option<&'a str>) {
    let mut offset = 0;
    for line in body.split_inclusive('\n') {
        if line
            .trim()
            .strip_prefix("## ")
            .is_some_and(|h| h.trim().eq_ignore_ascii_case(heading))
        {
            let under = body[offset + line.len()..].trim();
            return (body[..offset].trim(), (!under.is_empty()).then_some(under));
        }
        offset += line.len();
    }
    (body.trim(), None)
}

/// A problem's picture: the file it names (beside it, in the run's folder or from the project
/// root), else one beside it with its name.
fn picture_of(
    project: &Project,
    run: &Path,
    found: &Path,
    stem: &str,
    named: Option<&String>,
) -> Option<PathBuf> {
    if let Some(name) = named.filter(|n| !n.is_empty()) {
        return [found.join(name), run.join(name), project.root().join(name)]
            .into_iter()
            .find(|p| p.is_file());
    }
    ["png", "jpg", "jpeg", "webp"]
        .iter()
        .map(|ext| found.join(format!("{stem}.{ext}")))
        .find(|p| p.is_file())
}

// ---------------------------------------------------------------------------------------------
// A new run

/// Makes a run's folder with the user's words in `run.md`; its id (`<today>-<n>`).
pub fn new_run(project: &Project, ask: &str) -> Result<String> {
    let today = util::today();
    let root = dir(project);
    let id = (1..=9999)
        .map(|n| format!("{today}-{n}"))
        .find(|id| !root.join(id).exists())
        .ok_or_else(|| Error::Invalid("no free run name".to_owned()))?;
    let run = root.join(&id);
    std::fs::create_dir_all(run.join("tests"))
        .and_then(|()| std::fs::create_dir_all(run.join("found")))
        .map_err(|e| daichi_project::Error::io(&run, e))?;
    daichi_project::fsutil::write_atomic(
        &run.join("run.md"),
        format!("{}\n", ask.trim()).as_bytes(),
    )?;
    Ok(id)
}

/// The user names a run: `title:` in its `run.md`.
pub fn rename_run(project: &Project, run: &str, title: &str) -> Result<()> {
    let title = title.trim();
    if title.is_empty() {
        return Err(Error::Invalid("give the run a name".to_owned()));
    }
    let path = dir(project).join(run).join("run.md");
    if !valid_id(run) || !path.is_file() {
        return Err(Error::Invalid(format!("no test run {run:?}")));
    }
    let text = std::fs::read_to_string(&path).map_err(|e| daichi_project::Error::io(&path, e))?;
    let title = crate::releases::edit::yaml_scalar(&title.replace('\n', " "));
    let text = crate::releases::edit::set_frontmatter(&text, &[("title", Some(title))]);
    daichi_project::fsutil::write_atomic(&path, text.as_bytes())?;
    Ok(())
}

/// Deletes a run's folder, with its tests, what they found and its fix plan.
pub fn delete_run(project: &Project, run: &str) -> Result<()> {
    let path = dir(project).join(run);
    if !valid_id(run) || !path.is_dir() {
        return Err(Error::Invalid(format!("no test run {run:?}")));
    }
    std::fs::remove_dir_all(&path).map_err(|e| daichi_project::Error::io(&path, e))?;
    Ok(())
}

// ---------------------------------------------------------------------------------------------
// What the sessions are told

const NOBODY: &str = "Nobody is there to answer: when something is unclear, decide, write your guess down, and go on.";

fn quote(out: &mut String, text: &str) {
    for line in text.trim().lines() {
        let _ = writeln!(out, "> {line}");
    }
}

/// The plan agent's task: split the user's ask into small tests.
#[must_use]
pub fn plan_task(project: &Project, run: &str, ask: &str) -> String {
    let folder = format!(".daichi/tests/{run}");
    let mut out = format!(
        "Plan a test run of this game in `{folder}/`.\n\n**Name the run first, before anything else.** The user's screen shows the run by its name, and it has none until you write it: add `title:` frontmatter to `{folder}/run.md`, above their words, with 2 to 5 words that say what this run tests (`Shop on small phones`).\n\nThen load the `daichi-testing` skill: it has the format and the rules.\n\n## What the user wants tested\n\n"
    );
    quote(&mut out, ask);
    let _ = write!(
        out,
        "\nLook at the game (its docs, screens and Scenarios in `.daichi/scenarios/`) and write one file per test in `{folder}/tests/` (`01-first-minutes.md`, `02-…`), in the order they should play. Each test fits one agent in one sitting: one screen or one flow, one goal, on named screen sizes; if in doubt, split it.\n\nDon't play the tests: when the user presses Run, Daichi starts one play agent per test.\n"
    );
    let devices = &project.config.devices;
    if !devices.is_empty() {
        let _ = writeln!(
            out,
            "\nThe game's screen sizes: {}.",
            devices
                .iter()
                .map(|d| format!("`{d}`"))
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    let _ = write!(out, "\n{NOBODY} Then run `daichi done`.\n");
    out
}

/// A play agent's task: play one test and save what it finds.
#[must_use]
pub fn play_task(run: &TestRun, test: &TestCase) -> String {
    let folder = format!(".daichi/tests/{}", run.id);
    let mut out = format!(
        "Play one test of this game and save what you find. Load the `daichi-testing` skill first (how to save), then `daichi-test` (how to play the running game).\n\n## The test: {}\n\n`{}`",
        test.title, test.file
    );
    if !test.goal.is_empty() {
        let _ = write!(out, " · goal: {}", test.goal);
    }
    out.push_str("\n\n");
    quote(&mut out, &test.text);
    if let Some(s) = &test.scenario {
        let _ = writeln!(
            out,
            "\nStart at the Scenario `{s}` (`?daichi=game&scenario={s}` on the running game) instead of playing from the start."
        );
    }
    let others: Vec<&Found> = run
        .found
        .iter()
        .filter(|f| f.test.as_deref() != Some(test.id.as_str()))
        .take(40)
        .collect();
    if !others.is_empty() {
        out.push_str("\n## Already found by other tests\n\n");
        for f in others {
            let _ = writeln!(out, "- {}", f.title);
        }
    }
    let _ = write!(
        out,
        "\nBefore saving a problem, check the game doesn't mean it: its game plan (`docs/brief.md` and the docs it links, `.daichi/direction/`), the user's answers (`{CALLS}`), and what earlier runs sorted `meant to be` (`.daichi/tests/*/found/`). If they show it is on purpose, it is not a problem.\n\nSave each problem as `{folder}/found/{id}-<n>.md` with its picture `{id}-<n>.png` beside it. Write only inside `{folder}/`: never change the game, other agents are playing it too. When you are done, add a few lines under `## Notes` in `{file}`: what you tried, what you could not test.\n\n{NOBODY} Then run `daichi done`.\n",
        id = test.id,
        file = test.file,
    );
    out
}

/// The sort agent's task (Plan the fixes): check each problem not sorted yet, sort it, and write
/// the fix plan.
#[must_use]
pub fn sort_task(run: &TestRun) -> String {
    let folder = format!(".daichi/tests/{}", run.id);
    let mut out = String::from(
        "Plan the fixes for what testing found in this game. Load the `daichi-testing` skill first: it has the format (\"Planning the fixes\").\n\nAgents sometimes flag what is not a problem, or what the game means to do, so check each problem before anything is fixed. Fixes in one lane go one at a time, in the order you write them; fixes in different lanes may go at the same time. Each changes the game, so plan them so one fix doesn't break another.\n\n## What was found\n\n",
    );
    for f in run.found.iter().filter(|f| f.unfixed()) {
        let _ = write!(out, "- `{}`: {}", f.file, f.title);
        if f.decided {
            let sorted = f.sorted.as_deref().unwrap_or("");
            let _ = write!(out, " (the user sorted it: {sorted}; keep it so)");
        } else if let Some(sorted) = &f.sorted {
            let _ = write!(out, " (sorted before: {sorted})");
        }
        out.push('\n');
    }
    let made: Vec<&Fix> = run.fixes.iter().filter(|f| f.session.is_some()).collect();
    if !made.is_empty() {
        out.push_str("\n## Fixes already made or being made (keep these files as they are)\n\n");
        for f in made {
            let _ = writeln!(out, "- `{}`: {}", f.file, f.title);
        }
    }
    let _ = write!(
        out,
        "\nFor each problem: read it, look at the game plan (its docs in `docs/`, starting at `docs/brief.md`; its rules in `.daichi/direction/`) and at the code it would touch, and when you are not sure it is real, play its steps on the running game. Never change the game. Then set `sorted:` and `why:` in its file. The user is the last resort: sort a problem `needs you` only when the game plan, the user's past answers (`{CALLS}`), the code and playing it all leave it open.\n\nThen write the fix plan in `{folder}/fixes/`, one file per fix (`01-…md`, `02-…`), in the order they should go, and put `fix:` on each problem it covers. Group by part of the game (one screen, system or feature), so each fix takes all the related bugs there: even a big round comes to about 20 to 25 fixes, a small one to fewer. Give each fix a `lane:`, a short name for the part of the game it changes: fixes that change the same files or systems, or that need another fix done first, share a lane; a fix in its own lane changes things no other lane touches, so it can be made while other lanes are being fixed. Fixes not started yet are yours to merge or rewrite; delete the files you merge away and point their problems' `fix:` at the new fix.\n\n{NOBODY} Then run `daichi done`.\n"
    );
    out
}

/// A fix agent's task: make one fix of the fix plan, play again what it could break, and say how
/// each problem went.
#[must_use]
pub fn fix_task(run: &TestRun, fix: &Fix) -> String {
    let mut out = format!(
        "Make one fix from the fix plan of this game. Load the `daichi-testing` skill first.\n\n## The fix: {}\n\n`{}`\n\n",
        fix.title, fix.file
    );
    quote(&mut out, &fix.text);
    for (label, value) in [
        ("Follows the game plan", &fix.follows),
        ("Careful", &fix.careful),
        ("Play again after it", &fix.retest),
        ("Lane", &fix.lane),
    ] {
        if let Some(v) = value {
            let _ = writeln!(out, "\n**{label}:** {v}");
        }
    }
    if fix.lane.is_some() {
        out.push_str("\nOther fix agents may be making fixes of other lanes at the same time, in the same game folder. Change only what your fix needs; changes you did not make are theirs, leave them as they are.\n");
    }
    out.push_str("\n## Its problems\n\n");
    let mine = || {
        run.found
            .iter()
            .filter(|f| f.fix.as_deref() == Some(fix.id.as_str()))
    };
    for f in mine().filter(|f| f.to_fix()) {
        let _ = writeln!(out, "- `{}`: {} ({})", f.file, f.title, f.status);
    }
    let waiting: Vec<&Found> = mine().filter(|f| f.unfixed() && !f.to_fix()).collect();
    if !waiting.is_empty() {
        out.push_str("\nNot to fix (not sorted as a bug, or waiting for the user): leave these as they are.\n\n");
        for f in waiting {
            let _ = writeln!(out, "- `{}`: {}", f.file, f.title);
        }
    }
    let _ = write!(
        out,
        "\nFix each problem in the game. Then play its steps again, and play the tests it names to play again (in `.daichi/tests/{run}/tests/`), to be sure nothing else broke. Set each problem's `status:` to `fixed` or `still there`, with a line saying what you changed or why it is still there. Add a few lines under `## Notes` in `{file}`: what you changed, and what playing again showed.\n\n{NOBODY} Then run `daichi done`.\n",
        run = run.id,
        file = fix.file,
    );
    out
}

/// Where the user's answers to testing's questions are kept (`docs/your-calls.md`), so the sort
/// agent finds them in the game plan and doesn't ask again.
pub const CALLS: &str = "docs/your-calls.md";

/// The user sorts a problem themselves (`bug` or `meant to be`): it says so in its file, and
/// agents keep it as they said. When it was a question for them (`needs you`), the answer joins
/// [`CALLS`].
pub fn decide(project: &Project, run: &str, found: &str, sorted: &str) -> Result<()> {
    if !valid_id(run) || !valid_id(found) {
        return Err(Error::Invalid("no such problem".to_owned()));
    }
    let sorted = sorted.trim();
    if sorted != BUG && sorted != MEANT {
        return Err(Error::Invalid(format!("sort it as {BUG:?} or {MEANT:?}")));
    }
    let path = dir(project)
        .join(run)
        .join("found")
        .join(format!("{found}.md"));
    let text = std::fs::read_to_string(&path)
        .map_err(|_| Error::Invalid(format!("no problem {found:?}")))?;
    let (fields, _) = read_md(&text);
    if fields.get("sorted").map(String::as_str) == Some("needs you") {
        let title = fields.get("title").map_or(found, String::as_str);
        let question = fields.get("why").map_or("", String::as_str);
        let answer = if sorted == BUG {
            "a bug, fix it"
        } else {
            "meant to be"
        };
        let calls = project.root().join(CALLS);
        let mut out = std::fs::read_to_string(&calls).unwrap_or_else(|_| {
            "# Your calls\n\nWhat you answered when testing asked. Agents read this before asking again.\n\n".to_owned()
        });
        let _ = writeln!(out, "- {title}: {question} You said: {answer}.");
        daichi_project::fsutil::write_atomic(&calls, out.as_bytes())?;
    }
    let text = crate::releases::edit::set_frontmatter(
        &text,
        &[
            ("sorted", Some(sorted.to_owned())),
            ("decided", Some("you".to_owned())),
        ],
    );
    daichi_project::fsutil::write_atomic(&path, text.as_bytes())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> (tempfile::TempDir, Project) {
        let tmp = tempfile::tempdir().expect("tempdir");
        let project =
            daichi_project::init::init(tmp.path(), daichi_project::init::InitOptions::default())
                .expect("init");
        (tmp, project)
    }

    fn write(path: &Path, text: &str) {
        std::fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
        std::fs::write(path, text).expect("write");
    }

    #[test]
    fn a_run_is_renamed_and_deleted() {
        let (_tmp, project) = project();
        let id = new_run(&project, "the shop on small phones").expect("new run");
        rename_run(&project, &id, "Shop: small phones").expect("rename");
        let r = run(&project, &id).expect("run");
        assert_eq!(r.title.as_deref(), Some("Shop: small phones"));
        assert_eq!(r.ask, "the shop on small phones");
        delete_run(&project, &id).expect("delete");
        assert!(run(&project, &id).is_none());
        assert!(delete_run(&project, "../x").is_err());
    }

    #[test]
    fn reads_a_run_as_the_agents_wrote_it() {
        let (_tmp, p) = project();
        let id = new_run(&p, "The whole game, deeply.").expect("new run");
        assert!(id.ends_with("-1"), "{id}");
        let second = new_run(&p, "Again").expect("second");
        assert_eq!(second, format!("{}-2", id.trim_end_matches("-1")));
        let run = dir(&p).join(&id);
        write(
            &dir(&p).join(&second).join("run.md"),
            "---\ntitle: Again, shorter\n---\nAgain\n",
        );
        write(
            &run.join("tests/02-shop-small-phone.md"),
            "---\ntitle: Shop on the smallest phone\ngoal: Looks\nscenario: shop\n---\nOpen every part of the shop.\n\n## Notes\nTried all tabs.\n",
        );
        write(
            &run.join("tests/01-first-minutes.md"),
            "Play the first five minutes.\n",
        );
        write(
            &run.join("found/02-shop-small-phone-1.md"),
            "---\ntitle: Coin count spills out of its box\ntest: 02-shop-small-phone\nwhere: Shop · small phone\nsure: 3\nstatus: open\n---\nAt 1,250,000 coins the number runs past the edge.\n\n## Steps\n1. Open the Shop.\n",
        );
        write(&run.join("found/02-shop-small-phone-1.png"), "png");
        write(
            &run.join("found/broken.md"),
            "---\ntitle: [oops\n---\nStill shows.\n",
        );

        let state = state(&p);
        assert_eq!(state.runs.len(), 2);
        let r = state.runs.iter().find(|r| r.id == id).expect("run");
        assert_eq!(r.title, None);
        let named = state.runs.iter().find(|r| r.id == second).expect("second");
        assert_eq!(named.title.as_deref(), Some("Again, shorter"));
        assert_eq!(named.ask, "Again");
        let ids: Vec<&str> = r.tests.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, ["01-first-minutes", "02-shop-small-phone"]);
        let shop = &r.tests[1];
        assert_eq!(shop.goal, "Looks");
        assert_eq!(shop.scenario.as_deref(), Some("shop"));
        assert_eq!(shop.text, "Open every part of the shop.");
        assert_eq!(shop.notes.as_deref(), Some("Tried all tabs."));
        assert_eq!(r.tests[0].title, "01-first-minutes");

        let f = r
            .found
            .iter()
            .find(|f| f.id.ends_with("-1"))
            .expect("found");
        assert_eq!(f.place.as_deref(), Some("Shop · small phone"));
        assert_eq!(f.sure.as_deref(), Some("3"));
        assert_eq!(f.steps.as_deref(), Some("1. Open the Shop."));
        assert!(
            f.picture
                .as_deref()
                .is_some_and(|p| p.ends_with("found/02-shop-small-phone-1.png"))
        );
        assert!(f.unfixed());
        assert_eq!(r.found_by("02-shop-small-phone").count(), 1);

        let broken = r.found.iter().find(|f| f.id == "broken").expect("broken");
        assert_eq!(broken.title, "broken");
        assert!(broken.text.contains("Still shows."), "{}", broken.text);

        let play = play_task(r, shop);
        assert!(play.contains("scenario=shop"), "{play}");
        assert!(play.contains(CALLS), "{play}");
        assert!(play.contains("found/02-shop-small-phone-<n>.md"), "{play}");
        let sort = sort_task(r);
        assert!(sort.contains("found/02-shop-small-phone-1.md"), "{sort}");
        let planned = plan_task(&p, &id, "The whole game, deeply.");
        assert!(planned.contains("> The whole game, deeply."), "{planned}");
    }

    #[test]
    fn reads_the_fix_plan_and_keeps_the_users_sort() {
        let (_tmp, p) = project();
        let id = new_run(&p, "The shop").expect("new run");
        let run = dir(&p).join(&id);
        write(
            &run.join("found/01-shop-1.md"),
            "---\ntitle: Price shows NaN\ntest: 01-shop\nstatus: open\nsorted: bug\nwhy: The plan says prices always show.\nfix: 01-shop-prices\n---\nNaN.\n",
        );
        write(
            &run.join("found/01-shop-2.md"),
            "---\ntitle: Enemies are slow\ntest: 01-shop\nstatus: open\nsorted: needs you\nwhy: Should they be slow?\nfix: 01-shop-prices\n---\nSlow.\n",
        );
        write(
            &run.join("fixes/01-shop-prices.md"),
            "---\ntitle: The shop shows every price\nfollows: Shop › prices always show\ncareful: The coin counter reads the same list.\nretest: 01-shop\nlane: shop\n---\nGive the hat its price.\n",
        );
        let r = super::run(&p, &id).expect("run");
        assert_eq!(r.fixes.len(), 1);
        let fix = &r.fixes[0];
        assert_eq!(fix.follows.as_deref(), Some("Shop › prices always show"));
        assert_eq!(fix.text, "Give the hat its price.");
        assert_eq!(fix.lane.as_deref(), Some("shop"));
        assert!(r.found[0].to_fix());
        assert!(!r.found[1].to_fix());
        let task = fix_task(&r, fix);
        assert!(task.contains("found/01-shop-1.md"), "{task}");
        assert!(task.contains("leave these as they are"), "{task}");

        decide(&p, &id, "01-shop-2", BUG).expect("decide");
        assert!(decide(&p, &id, "01-shop-2", "maybe").is_err());
        assert!(decide(&p, &id, "../x", BUG).is_err());
        let r = super::run(&p, &id).expect("run");
        assert!(r.found[1].decided && r.found[1].to_fix());
        assert_eq!(r.found[1].why.as_deref(), Some("Should they be slow?"));
        assert!(sort_task(&r).contains("the user sorted it: bug"));
        let calls = std::fs::read_to_string(p.root().join(CALLS)).expect("calls");
        assert!(
            calls.contains("- Enemies are slow: Should they be slow? You said: a bug, fix it."),
            "{calls}"
        );
        decide(&p, &id, "01-shop-1", MEANT).expect("decide a bug");
        let again = std::fs::read_to_string(p.root().join(CALLS)).expect("calls");
        assert_eq!(again, calls, "only questions join it");
    }

    #[test]
    fn newer_runs_come_first() {
        let mut ids = ["2026-12-17-9", "2026-12-17-10", "2026-12-16-3"];
        ids.sort_by_key(|id| std::cmp::Reverse(run_order(id)));
        assert_eq!(ids, ["2026-12-17-10", "2026-12-17-9", "2026-12-16-3"]);
    }
}
