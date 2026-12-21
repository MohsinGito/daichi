//! Testing (plan `docs/plans/testing-tab.md`): the user says what to test, a plan agent writes the
//! tests, and Run plays them, a few at a time, until none are left. Then a sort agent checks what
//! they found and writes the fix plan (it starts by itself when a round of play ends with problems
//! not sorted yet), and Start fixing makes the fixes in order, a few at a time when they are in
//! different lanes (one at a time within a lane). Daichi only starts agents and shows what they saved.
//!
//! A round lives in memory: which run, which job and how many at a time. Each time a testing
//! session ends its turn (however it ended), [`Daemon::tests_step`] starts the next tests.

use std::collections::{BTreeSet, HashMap};
use std::sync::{Arc, Mutex};

use daichi_engine::brief::BriefRequest;
use daichi_engine::sessions::{SessionRecord, SessionStatus};
use daichi_engine::testing::{self, Fix, Going, TestCase, TestRun, TestSession, TestsState};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::handlers::blocking;
use super::project::ProjectHandle;
use super::sessions::SessionSpec;
use super::{Daemon, RpcResult, rpc_error};
use crate::api::{Ack, ProjectRef, RpcErrorCode, SessionIdParams};

/// The most agents a play round runs at once.
const MAX_PARALLEL: u8 = 10;

/// `tests.start`: a new run from the user's words; its plan agent starts.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TestsStartParams {
    pub project: String,
    /// What to test, in the user's words.
    pub ask: String,
}

/// `tests.run`: plays the run's tests not played yet (`play`), or makes the fix plan's fixes in
/// order (`fix`; at most one per lane at a time).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export, optional_fields)]
pub struct TestsRunParams {
    pub project: String,
    pub run: String,
    /// `play` (default) or `fix`.
    #[serde(default)]
    pub job: Option<String>,
    /// How many agents at a time, 1 to 10 (default 1).
    #[serde(default)]
    pub parallel: Option<u8>,
}

/// `tests.pause`: no new tests start, and the agents playing now stop where they are.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TestsRunRef {
    pub project: String,
    pub run: String,
}

/// `tests.resume`: the agents Pause stopped carry on, and new tests (or fixes) start again, with
/// how many at a time when given.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export, optional_fields)]
pub struct TestsResumeParams {
    pub project: String,
    pub run: String,
    /// How many agents at a time from now on, 1 to 10.
    #[serde(default)]
    pub parallel: Option<u8>,
}

/// `tests.sort`: the user sorts a problem themselves, `bug` or `meant to be`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TestsSortParams {
    pub project: String,
    pub run: String,
    /// The problem (its file's name without `.md`).
    pub found: String,
    /// `bug` or `meant to be`.
    pub sorted: String,
}

/// `tests.rename`: the user names a run.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TestsRenameParams {
    pub project: String,
    pub run: String,
    pub title: String,
}

/// The round a project is running.
#[derive(Debug, Clone)]
struct Round {
    run: String,
    job: String,
    parallel: usize,
    /// When it started (Unix ms): a test gets one session per round.
    since: f64,
    /// Tests (or fixes) whose session is being started.
    starting: BTreeSet<String>,
    /// Paused: nothing new starts until Resume.
    paused: bool,
}

/// What a step does next.
enum Pick {
    /// The round was paused or replaced meanwhile.
    Gone,
    /// Nothing left to start and nothing playing.
    Over,
    Start(Vec<Next>),
}

/// A test to play or a fix to make, with what its agent is told.
struct Next {
    id: String,
    /// A fix's lane: one fix of a lane at a time. Tests have none.
    lane: Option<String>,
    item: String,
    title: String,
    task: String,
}

/// Every project's round, and why the last one ended early.
#[derive(Default)]
pub struct TestRounds {
    rounds: Mutex<HashMap<String, Round>>,
    /// `(run, why)` by project.
    stopped: Mutex<HashMap<String, (String, String)>>,
}

impl TestRounds {
    fn round(&self, project: &str) -> Option<Round> {
        self.rounds
            .lock()
            .expect("test rounds lock poisoned")
            .get(project)
            .cloned()
    }

    fn end(&self, project: &str, why: Option<(String, String)>) {
        self.rounds
            .lock()
            .expect("test rounds lock poisoned")
            .remove(project);
        let mut stopped = self.stopped.lock().expect("test rounds lock poisoned");
        match why {
            Some(why) => stopped.insert(project.to_owned(), why),
            None => stopped.remove(project),
        };
    }

    /// Picks the round's next tests under the lock, so two steps never start the same one: `choose`
    /// gets the round as it is now and answers the tests to start, or `None` when it is over.
    fn pick(
        &self,
        project: &str,
        seen: &Round,
        choose: impl FnOnce(&Round) -> Option<Vec<Next>>,
    ) -> Pick {
        let mut rounds = self.rounds.lock().expect("test rounds lock poisoned");
        let Some(now) = rounds.get_mut(project).filter(|r| {
            r.run == seen.run && r.job == seen.job && r.since.to_bits() == seen.since.to_bits()
        }) else {
            return Pick::Gone;
        };
        match choose(now) {
            None => Pick::Over,
            Some(picks) => {
                now.starting.extend(picks.iter().map(|t| t.id.clone()));
                Pick::Start(picks)
            }
        }
    }

    /// Pauses or resumes the project's round on `run` (with how many at a time from now on, when
    /// given); whether there was one.
    fn set_paused(&self, project: &str, run: &str, paused: bool, parallel: Option<u8>) -> bool {
        let mut rounds = self.rounds.lock().expect("test rounds lock poisoned");
        match rounds.get_mut(project).filter(|r| r.run == run) {
            Some(round) => {
                round.paused = paused;
                if let Some(n) = parallel {
                    round.parallel = usize::from(n.clamp(1, MAX_PARALLEL));
                }
                true
            }
            None => false,
        }
    }

    /// A test's (or fix's) session has started (or could not): it no longer counts as starting.
    fn started(&self, project: &str, test: &str) {
        if let Some(r) = self
            .rounds
            .lock()
            .expect("test rounds lock poisoned")
            .get_mut(project)
        {
            r.starting.remove(test);
        }
    }

    /// The runs with what Daichi is doing with them.
    fn mark(&self, project: &str, state: &mut TestsState) {
        let round = self.round(project);
        let stopped = self
            .stopped
            .lock()
            .expect("test rounds lock poisoned")
            .get(project)
            .cloned();
        for run in &mut state.runs {
            mark_run(run, round.as_ref(), stopped.as_ref());
        }
    }
}

fn mark_run(run: &mut TestRun, round: Option<&Round>, stopped: Option<&(String, String)>) {
    run.going = round.filter(|r| r.run == run.id).map(|r| Going {
        job: r.job.clone(),
        parallel: u8::try_from(r.parallel).unwrap_or(MAX_PARALLEL),
        paused: r.paused,
    });
    run.stopped = stopped
        .filter(|(id, _)| *id == run.id)
        .map(|(_, why)| why.clone());
}

/// A fix's lane, as Daichi compares it; fixes without one share the empty lane.
fn lane_of(fix: &Fix) -> String {
    fix.lane.as_deref().unwrap_or("").trim().to_lowercase()
}

/// Up to `free` of `next`, in order: not being started, and at most one per lane, none in a lane
/// `taken` already.
fn take_free(
    next: Vec<Next>,
    starting: &BTreeSet<String>,
    mut taken: BTreeSet<String>,
    free: usize,
) -> Vec<Next> {
    next.into_iter()
        .filter(|n| !starting.contains(&n.id))
        .filter(|n| n.lane.as_ref().is_none_or(|l| taken.insert(l.clone())))
        .take(free)
        .collect()
}

fn invalid(msg: impl Into<String>) -> crate::api::RpcError {
    rpc_error(RpcErrorCode::Invalid, msg)
}

/// Started before this round (or never): each test or fix gets one session a round.
fn not_this_round(session: Option<&TestSession>, round: &Round) -> bool {
    session.is_none_or(|s| s.started < round.since)
}

/// Whether a test still needs playing this round: not played yet, and no session this round.
fn wanted_test(test: &TestCase, round: &Round) -> bool {
    let played = test
        .play
        .as_ref()
        .is_some_and(|s| matches!(s.status, SessionStatus::Done | SessionStatus::Waiting));
    !played && not_this_round(test.play.as_ref(), round)
}

/// Whether a fix still needs making this round: a problem of its is a bug not fixed, and no
/// session this round.
fn wanted_fix(run: &TestRun, fix: &Fix, round: &Round) -> bool {
    run.found
        .iter()
        .any(|f| f.fix.as_deref() == Some(fix.id.as_str()) && f.to_fix())
        && not_this_round(fix.session.as_ref(), round)
}

/// Problems a sort agent has not looked at yet.
fn unsorted(run: &TestRun) -> bool {
    run.found.iter().any(|f| f.unfixed() && f.sorted.is_none())
}

impl Daemon {
    async fn publish_tests(self: &Arc<Self>, handle: &Arc<ProjectHandle>) {
        self.publish_parts(handle, &["tests"]).await;
    }

    /// Topic `project/<id>/tests`: the runs from their files, with the round going now.
    pub(super) async fn tests_snapshot(
        self: &Arc<Self>,
        project_id: &str,
    ) -> RpcResult<TestsState> {
        let project = self.project(project_id)?.project();
        let mut state = blocking(move || Ok(testing::state(&project))).await?;
        self.test_rounds.mark(project_id, &mut state);
        Ok(state)
    }

    async fn read_test_run(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        run: &str,
    ) -> RpcResult<TestRun> {
        let project = handle.project();
        let id = run.to_owned();
        blocking(move || {
            testing::run(&project, &id)
                .ok_or_else(|| rpc_error(RpcErrorCode::NotFound, format!("no test run {id:?}")))
        })
        .await
    }

    async fn start_test_session(
        self: &Arc<Self>,
        project_id: &str,
        job: &str,
        item: String,
        title: String,
        task: String,
    ) -> RpcResult<SessionRecord> {
        let spec = SessionSpec {
            request: BriefRequest {
                section: testing::SECTION.to_owned(),
                job: job.to_owned(),
                task,
                ..BriefRequest::default()
            },
            title: Some(title),
            item: Some(item),
            ..SessionSpec::default()
        };
        Box::pin(self.start_session(project_id, spec)).await
    }

    /// Starts the round's next tests, up to how many at a time; ends the round when none are left,
    /// none are playing and the plan agent is not writing more. Called by Run and each time a
    /// testing session ends its turn.
    async fn tests_step(self: &Arc<Self>, project_id: &str) {
        let Some(round) = self.test_rounds.round(project_id).filter(|r| !r.paused) else {
            return;
        };
        let Ok(handle) = self.project(project_id) else {
            return;
        };
        let Ok(run) = self.read_test_run(&handle, &round.run).await else {
            self.test_rounds.end(project_id, None);
            self.publish_tests(&handle).await;
            return;
        };
        let active = self.sessions.active(project_id);
        let busy =
            |s: &Option<TestSession>| s.as_ref().is_some_and(|s| active.contains(&s.session));
        let fixing = round.job == testing::FIX_JOB;
        let (playing, next): (usize, Vec<Next>) = if fixing {
            (
                run.fixes.iter().filter(|f| busy(&f.session)).count(),
                run.fixes
                    .iter()
                    .filter(|f| !busy(&f.session) && wanted_fix(&run, f, &round))
                    .map(|f| Next {
                        id: f.id.clone(),
                        lane: Some(lane_of(f)),
                        item: testing::fix_item(&run.id, &f.id),
                        title: format!("Fix · {}", f.title),
                        task: testing::fix_task(&run, f),
                    })
                    .collect(),
            )
        } else {
            (
                run.tests.iter().filter(|t| busy(&t.play)).count(),
                run.tests
                    .iter()
                    .filter(|t| !busy(&t.play) && wanted_test(t, &round))
                    .map(|t| Next {
                        id: t.id.clone(),
                        lane: None,
                        item: testing::test_item(&run.id, &t.id),
                        title: format!("Test · {}", t.title),
                        task: testing::play_task(&run, t),
                    })
                    .collect(),
            )
        };
        // The plan agent may still be writing tests, the sort agent fixes.
        let writing = busy(if fixing { &run.sort } else { &run.plan });
        let picks = self.test_rounds.pick(project_id, &round, |now| {
            let free = now.parallel.saturating_sub(playing + now.starting.len());
            // A lane with a fix at work (or being started) takes no other.
            let taken = run
                .fixes
                .iter()
                .filter(|f| busy(&f.session) || now.starting.contains(&f.id))
                .map(lane_of)
                .collect();
            let picks = take_free(next, &now.starting, taken, free);
            let over = picks.is_empty() && playing == 0 && now.starting.is_empty() && !writing;
            (!over).then_some(picks)
        });
        let picks = match picks {
            Pick::Gone => return,
            Pick::Over => {
                self.test_rounds.end(project_id, None);
                // Played through: the fix plan is written while the user is away.
                let played_now = run
                    .tests
                    .iter()
                    .any(|t| t.play.as_ref().is_some_and(|s| s.started >= round.since));
                if !fixing && played_now && unsorted(&run) && !busy(&run.sort) {
                    if let Err(err) = self.start_sort(project_id, &run).await {
                        tracing::warn!(err = err.message, "could not start planning the fixes");
                    }
                }
                self.publish_tests(&handle).await;
                return;
            }
            Pick::Start(picks) => picks,
        };
        for next in picks {
            let started = self
                .start_test_session(project_id, &round.job, next.item, next.title, next.task)
                .await;
            self.test_rounds.started(project_id, &next.id);
            if let Err(err) = started {
                tracing::warn!(
                    item = next.id,
                    err = err.message,
                    "could not start a test agent"
                );
                self.test_rounds
                    .end(project_id, Some((run.id.clone(), err.message)));
                break;
            }
        }
        self.publish_tests(&handle).await;
    }

    /// Starts the run's sort agent (Plan the fixes).
    async fn start_sort(self: &Arc<Self>, project_id: &str, run: &TestRun) -> RpcResult<()> {
        self.start_test_session(
            project_id,
            testing::SORT_JOB,
            testing::sort_item(&run.id),
            "Testing · Plan the fixes".to_owned(),
            testing::sort_task(run),
        )
        .await
        .map(drop)
    }

    // -----------------------------------------------------------------------------------------
    // RPCs

    pub(crate) async fn tests_state(self: &Arc<Self>, params: ProjectRef) -> RpcResult<TestsState> {
        self.tests_snapshot(&params.project).await
    }

    /// A new run: its folder with the user's words, and its plan agent.
    pub(crate) async fn tests_start(
        self: &Arc<Self>,
        params: TestsStartParams,
    ) -> RpcResult<TestRun> {
        let handle = self.project(&params.project)?;
        let ask = params.ask.trim().to_owned();
        if ask.is_empty() {
            return Err(invalid("say what to test"));
        }
        let project = handle.project();
        let words = ask.clone();
        let (id, task) = blocking(move || {
            let id = testing::new_run(&project, &words)?;
            let task = testing::plan_task(&project, &id, &words);
            Ok((id, task))
        })
        .await?;
        self.start_test_session(
            &params.project,
            testing::PLAN_JOB,
            testing::run_item(&id),
            "Testing · Plan the tests".to_owned(),
            task,
        )
        .await?;
        self.publish_tests(&handle).await;
        let mut run = self.read_test_run(&handle, &id).await?;
        mark_run(&mut run, None, None);
        Ok(run)
    }

    /// Run (or Start fixing): starts a round on the run, replacing any other.
    pub(crate) async fn tests_run(self: &Arc<Self>, params: TestsRunParams) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        self.read_test_run(&handle, &params.run).await?;
        let job = params.job.unwrap_or_else(|| testing::PLAY_JOB.to_owned());
        if job != testing::PLAY_JOB && job != testing::FIX_JOB {
            return Err(invalid(format!("unknown test job {job:?}")));
        }
        let parallel = params.parallel.unwrap_or(1).clamp(1, MAX_PARALLEL);
        self.test_rounds.end(&params.project, None);
        self.test_rounds
            .rounds
            .lock()
            .expect("test rounds lock poisoned")
            .insert(
                params.project.clone(),
                Round {
                    run: params.run.clone(),
                    job,
                    parallel: usize::from(parallel),
                    since: daichi_engine::sessions::now(),
                    starting: BTreeSet::new(),
                    paused: false,
                },
            );
        self.tests_step(&params.project).await;
        let stopped = self
            .test_rounds
            .stopped
            .lock()
            .expect("test rounds lock poisoned")
            .get(&params.project)
            .filter(|(run, _)| *run == params.run)
            .map(|(_, why)| why.clone());
        match stopped {
            Some(why) => Err(invalid(why)),
            None => Ok(Ack { ok: true }),
        }
    }

    /// Plan the fixes: the sort agent checks what was found and writes the fix plan.
    pub(crate) async fn tests_plan_fixes(self: &Arc<Self>, params: TestsRunRef) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let run = self.read_test_run(&handle, &params.run).await?;
        let active = self.sessions.active(&params.project);
        if run
            .sort
            .as_ref()
            .is_some_and(|s| active.contains(&s.session))
        {
            return Err(invalid("the fixes are being planned already"));
        }
        self.start_sort(&params.project, &run).await?;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// The user sorts a problem: a bug to fix, or meant to be.
    pub(crate) async fn tests_sort(self: &Arc<Self>, params: TestsSortParams) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            testing::decide(&project, &params.run, &params.found, &params.sorted)?;
            Ok(())
        })
        .await?;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// Stops the run's agents at work: its testers and fixers, and with `all` its plan and sort
    /// agents too.
    async fn stop_run_agents(self: &Arc<Self>, project: &str, run: &TestRun, all: bool) {
        let active = self.sessions.active(project);
        let writers = [&run.plan, &run.sort].into_iter().filter(|_| all);
        let going: Vec<String> = run
            .tests
            .iter()
            .map(|t| &t.play)
            .chain(run.fixes.iter().map(|f| &f.session))
            .chain(writers)
            .flatten()
            .map(|s| s.session.clone())
            .filter(|s| active.contains(s))
            .collect();
        for id in going {
            let stop = SessionIdParams {
                project: project.to_owned(),
                id,
                by: None,
            };
            if let Err(err) = Box::pin(self.session_stop(stop)).await {
                tracing::warn!(err = err.message, "could not stop a testing agent");
            }
        }
    }

    /// Ends the round on `run`, if it is the one going, and stops every agent of the run.
    async fn stop_run(self: &Arc<Self>, project: &str, run: &TestRun) {
        if self
            .test_rounds
            .round(project)
            .is_some_and(|r| r.run == run.id)
        {
            self.test_rounds.end(project, None);
        }
        self.stop_run_agents(project, run, true).await;
    }

    /// Pause: no new tests start, and the agents playing (or fixing) now stop where they are.
    pub(crate) async fn tests_pause(self: &Arc<Self>, params: TestsRunRef) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        self.test_rounds
            .set_paused(&params.project, &params.run, true, None);
        let run = self.read_test_run(&handle, &params.run).await?;
        self.stop_run_agents(&params.project, &run, false).await;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// Stop: the round ends and every agent of the run stops, its plan and sort agents too.
    pub(crate) async fn tests_stop(self: &Arc<Self>, params: TestsRunRef) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let run = self.read_test_run(&handle, &params.run).await?;
        self.stop_run(&params.project, &run).await;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// The user names a run.
    pub(crate) async fn tests_rename(
        self: &Arc<Self>,
        params: TestsRenameParams,
    ) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let project = handle.project();
        blocking(move || {
            testing::rename_run(&project, &params.run, &params.title)?;
            Ok(())
        })
        .await?;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// Deletes a run: its agents stop, then its folder goes.
    pub(crate) async fn tests_delete(self: &Arc<Self>, params: TestsRunRef) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let run = self.read_test_run(&handle, &params.run).await?;
        self.stop_run(&params.project, &run).await;
        let project = handle.project();
        blocking(move || {
            testing::delete_run(&project, &params.run)?;
            Ok(())
        })
        .await?;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// Resume: the agents Pause stopped carry on where they were, and new tests start again.
    pub(crate) async fn tests_resume(
        self: &Arc<Self>,
        params: TestsResumeParams,
    ) -> RpcResult<Ack> {
        let handle = self.project(&params.project)?;
        let round = self
            .test_rounds
            .round(&params.project)
            .filter(|r| r.run == params.run && r.paused)
            .ok_or_else(|| invalid("this run is not paused"))?;
        let run = self.read_test_run(&handle, &params.run).await?;
        let fixing = round.job == testing::FIX_JOB;
        let sessions: Vec<&TestSession> = if fixing {
            run.fixes
                .iter()
                .filter_map(|f| f.session.as_ref())
                .collect()
        } else {
            run.tests.iter().filter_map(|t| t.play.as_ref()).collect()
        };
        let stopped: Vec<String> = sessions
            .into_iter()
            .filter(|s| s.status == SessionStatus::Stopped && s.started >= round.since)
            .map(|s| s.session.clone())
            .collect();
        for id in stopped {
            let carry = SessionIdParams {
                project: params.project.clone(),
                id,
                by: None,
            };
            if let Err(err) = Box::pin(self.session_resume(carry)).await {
                tracing::warn!(err = err.message, "could not resume a test");
            }
        }
        self.test_rounds
            .set_paused(&params.project, &params.run, false, params.parallel);
        self.tests_step(&params.project).await;
        self.publish_tests(&handle).await;
        Ok(Ack { ok: true })
    }

    /// A testing session ended its turn: the cards move, and the round goes on.
    pub(crate) async fn after_testing_session(
        self: &Arc<Self>,
        handle: &Arc<ProjectHandle>,
        _record: &SessionRecord,
    ) {
        self.publish_tests(handle).await;
        Box::pin(self.tests_step(&handle.id)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use daichi_engine::testing::Found;

    fn session(status: SessionStatus, started: f64) -> TestSession {
        TestSession {
            session: format!("s-{started}"),
            status,
            started,
        }
    }

    fn test(id: &str, play: Option<(SessionStatus, f64)>) -> TestCase {
        TestCase {
            id: id.to_owned(),
            file: format!("{id}.md"),
            title: id.to_owned(),
            goal: String::new(),
            scenario: None,
            text: String::new(),
            notes: None,
            play: play.map(|(status, started)| session(status, started)),
        }
    }

    #[test]
    fn fixes_go_one_per_lane() {
        let next = |id: &str, lane: Option<&str>| Next {
            id: id.into(),
            lane: lane.map(Into::into),
            item: String::new(),
            title: String::new(),
            task: String::new(),
        };
        let ids = |picks: Vec<Next>| picks.into_iter().map(|n| n.id).collect::<Vec<_>>();
        let fixes = || {
            vec![
                next("a", Some("ui")),
                next("b", Some("ui")),
                next("c", Some("map")),
                next("d", Some("fight")),
                next("e", Some("sound")),
            ]
        };
        let none = BTreeSet::new();
        // The first of each lane, up to how many at a time.
        assert_eq!(
            ids(take_free(fixes(), &none, BTreeSet::new(), 3)),
            ["a", "c", "d"]
        );
        // Not in a lane already at work, nor one being started.
        let taken = BTreeSet::from(["map".to_owned()]);
        let starting = BTreeSet::from(["d".to_owned()]);
        assert_eq!(ids(take_free(fixes(), &starting, taken, 9)), ["a", "e"]);
        // Tests have no lane.
        let tests = vec![next("t1", None), next("t2", None)];
        assert_eq!(
            ids(take_free(tests, &none, BTreeSet::new(), 2)),
            ["t1", "t2"]
        );
    }

    fn fix(id: &str, started: Option<f64>) -> Fix {
        Fix {
            id: id.to_owned(),
            file: format!("{id}.md"),
            title: id.to_owned(),
            follows: None,
            careful: None,
            retest: None,
            lane: None,
            text: String::new(),
            notes: None,
            session: started.map(|t| session(SessionStatus::Done, t)),
        }
    }

    fn found(fix: &str, sorted: &str, status: &str) -> Found {
        Found {
            id: format!("{fix}-{sorted}"),
            file: String::new(),
            title: String::new(),
            test: None,
            kind: None,
            place: None,
            sure: None,
            picture: None,
            status: status.into(),
            text: String::new(),
            steps: None,
            sorted: Some(sorted.into()),
            why: None,
            fix: Some(fix.into()),
            decided: false,
        }
    }

    fn round(job: &str, since: f64) -> Round {
        Round {
            run: "r".into(),
            job: job.into(),
            parallel: 1,
            since,
            starting: BTreeSet::new(),
            paused: false,
        }
    }

    fn run(tests: Vec<TestCase>, fixes: Vec<Fix>, found: Vec<Found>) -> TestRun {
        TestRun {
            id: "r".into(),
            title: None,
            ask: String::new(),
            plan: None,
            tests,
            found,
            sort: None,
            fixes,
            going: None,
            stopped: None,
            cost: 0.0,
        }
    }

    #[test]
    fn a_test_plays_once_a_round_until_it_is_played() {
        let r = run(
            vec![
                test("a", None),
                test("b", Some((SessionStatus::Done, 5.0))),
                test("c", Some((SessionStatus::Waiting, 5.0))),
                test("d", Some((SessionStatus::Failed, 5.0))),
                test("e", Some((SessionStatus::Failed, 20.0))),
            ],
            Vec::new(),
            Vec::new(),
        );
        let now = round(testing::PLAY_JOB, 10.0);
        let picked: Vec<&str> = r
            .tests
            .iter()
            .filter(|t| wanted_test(t, &now))
            .map(|t| t.id.as_str())
            .collect();
        // Not played (a), and failed in an earlier round (d); not one that failed this round (e).
        assert_eq!(picked, ["a", "d"]);
    }

    #[test]
    fn fixing_takes_fixes_with_bugs_not_fixed() {
        let r = run(
            Vec::new(),
            vec![
                fix("a", None),
                fix("b", None),
                fix("c", None),
                fix("d", Some(20.0)),
                fix("e", None),
            ],
            vec![
                found("a", "bug", "open"),
                found("b", "bug", "fixed"),
                found("c", "meant to be", "open"),
                found("d", "bug", "still there"),
                found("e", "bug", "still there"),
            ],
        );
        let now = round(testing::FIX_JOB, 10.0);
        let picked: Vec<&str> = r
            .fixes
            .iter()
            .filter(|f| wanted_fix(&r, f, &now))
            .map(|f| f.id.as_str())
            .collect();
        // A bug open (a) or still there (e); not fixed (b), not a bug (c), not made this round (d).
        assert_eq!(picked, ["a", "e"]);
        assert!(!unsorted(&r));
    }
}
