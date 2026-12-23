//! `daichi release`: list the game's releases, add a new one to the roadmap (doc 23), run one's
//! tasks and see what they need (`drive.md` beside the `daichi-release` skill).
//! A new release gets its folder, `release.md` and plan board; the Roadmap shows it right away.

use std::time::{Duration, Instant};

use anyhow::{Result, bail};
use clap::Subcommand;
use daichi_engine::releases::edit::{self, NewRelease};
use daichi_engine::releases::{self, Release, ReleaseKind, Task, TaskStatus};
use daichi_engine::sessions::{self, SessionStatus};
use daichi_project::Project;
use serde_json::json;

use crate::agent::{ProjectArgs, open_project, print_json};
use crate::daemon_client;
use crate::task::pick_release;

#[derive(Debug, Subcommand)]
pub enum ReleaseCommand {
    /// The releases in roadmap order: id, version, name, phase, status, task count.
    List,
    /// Add a release: `daichi release new "v0.6 Events"` (or just `Events` for the next version).
    New {
        /// `v0.6 Events`, `0.6 Events` or just `Events`.
        #[arg(required = true, num_args = 1..)]
        text: Vec<String>,
        /// The player question it answers (its `## Goal`).
        #[arg(long)]
        goal: Option<String>,
        /// The phase it belongs to (`Prototype`, `MVP`, …).
        #[arg(long)]
        phase: Option<String>,
        /// client (default) or content.
        #[arg(long)]
        kind: Option<String>,
        /// Put it right after this release id (`v0-5`) on the roadmap (else at the end).
        #[arg(long)]
        after: Option<String>,
    },
    /// Build its tasks, as the user's Run does: in order, as many at once as its plan and the
    /// user's Parallel number allow.
    Run {
        /// The release id (`v0-3`); the current one without it.
        id: Option<String>,
    },
    /// Start no new tasks; the ones being built finish. `run` goes on.
    Pause,
    /// Where it stands and what it needs: questions to answer, blockers, tasks to look at.
    Status { id: Option<String> },
    /// Wait until a task being built needs something or is built, then print `status`. Exit 3
    /// when all still work after `timeout` seconds (run it again).
    Wait {
        id: Option<String>,
        #[arg(long, default_value_t = 100)]
        timeout: u64,
    },
}

pub fn cmd_release(args: &ProjectArgs, command: ReleaseCommand) -> Result<bool> {
    let project = open_project(args)?;
    match command {
        ReleaseCommand::List => {
            let state = releases::load(&project)?;
            if args.json {
                print_json(&state.releases)?;
                return Ok(true);
            }
            if state.releases.is_empty() {
                println!("no releases yet: add one with `daichi release new \"v0.1 Prototype\"`");
            }
            for r in &state.releases {
                let current = if state.current.as_deref() == Some(r.id.as_str()) {
                    "  (current)"
                } else {
                    ""
                };
                println!(
                    "{:<8} v{:<8} {:<28} {:<12} {:<9} {} tasks{current}",
                    r.id,
                    r.version,
                    r.name,
                    r.phase.as_deref().unwrap_or("-"),
                    r.status.as_str(),
                    r.tasks.len()
                );
            }
        }
        ReleaseCommand::New {
            text,
            goal,
            phase,
            kind,
            after,
        } => {
            let kind = match kind.as_deref() {
                None | Some("client") => ReleaseKind::Client,
                Some("content") => ReleaseKind::Content,
                Some(k) => bail!("unknown kind {k}: client or content"),
            };
            let release = edit::create_release(
                &project,
                &NewRelease {
                    text: text.join(" "),
                    goal,
                    phase,
                    kind: Some(kind),
                    after,
                    skin: None,
                },
            )?;
            if args.json {
                print_json(&release)?;
            } else {
                println!(
                    "added {} (v{} {}): write its features in .daichi/releases/{}/release.md, \
                     its plan board is `daichi board … {}`",
                    release.id, release.version, release.name, release.id, release.id
                );
            }
        }
        ReleaseCommand::Run { id } => {
            let id = pick_release(&project, id.as_deref())?.id;
            let at = daemon_client::open_project(project.root())?;
            let queue = daemon_client::call("release.build", &json!({ "project": at, "id": id }))?;
            if let Some(why) = queue["paused"].as_str() {
                println!("can't go on: {why}");
            }
            print_status(&project, &releases::load_release(&project, &id)?);
        }
        ReleaseCommand::Pause => {
            let at = daemon_client::open_project(project.root())?;
            daemon_client::call("release.pause", &json!({ "project": at }))?;
            println!("paused: what's being built finishes, nothing new starts");
        }
        ReleaseCommand::Status { id } => {
            print_status(&project, &pick_release(&project, id.as_deref())?);
        }
        ReleaseCommand::Wait { id, timeout } => {
            wait(&project, &pick_release(&project, id.as_deref())?, timeout)?;
        }
    }
    Ok(true)
}

/// `daichi release wait`: until one of the tasks being built now no longer is.
fn wait(project: &Project, release: &Release, timeout: u64) -> Result<()> {
    let working = |r: &Release| -> Vec<String> {
        let on = r
            .tasks
            .iter()
            .filter(|t| doing(project, t) == Doing::Working);
        on.map(|t| t.id.clone()).collect()
    };
    let before = working(release);
    let started = Instant::now();
    loop {
        let release = releases::load_release(project, &release.id)?;
        let now = working(&release);
        if before.is_empty() || before.iter().any(|id| !now.contains(id)) {
            print_status(project, &release);
            return Ok(());
        }
        if started.elapsed() > Duration::from_secs(timeout) {
            print_status(project, &release);
            println!(
                "still building: run `daichi release wait {}` again",
                release.id
            );
            std::process::exit(3);
        }
        std::thread::sleep(Duration::from_secs(2));
    }
}

/// Where a task stands for whoever runs the release.
#[derive(Debug, PartialEq, Eq)]
enum Doing {
    Todo,
    Working,
    /// Its agent asked this and waits.
    Asks(String),
    Blocked,
    Stopped,
    Review,
    Done,
}

fn doing(project: &Project, task: &Task) -> Doing {
    match task.status {
        TaskStatus::Todo => return Doing::Todo,
        TaskStatus::Review => return Doing::Review,
        TaskStatus::Done => return Doing::Done,
        TaskStatus::Building => {}
    }
    let halted = matches!(task.step.as_deref(), Some("stopped" | "failed"));
    let last = task
        .sessions
        .last()
        .and_then(|id| sessions::load(project, id).ok());
    match last {
        Some(r) if r.status.is_active() => Doing::Working,
        _ if !task.blocked.is_empty() => Doing::Blocked,
        Some(r) if r.status == SessionStatus::Waiting && !halted => {
            Doing::Asks(r.last_text.or(r.question).unwrap_or_default())
        }
        // Its work is in; Daichi moves it to Review in a moment.
        Some(r) if r.status == SessionStatus::Done && !halted => Doing::Working,
        _ => Doing::Stopped,
    }
}

/// The release in a few lines: what's being built, then each task that needs someone, with the
/// command that answers it.
fn print_status(project: &Project, release: &Release) {
    let all: Vec<(&Task, Doing)> = release
        .tasks
        .iter()
        .map(|t| (t, doing(project, t)))
        .collect();
    let ids = |what: &Doing| -> Vec<&str> {
        let of = all.iter().filter(|(_, d)| d == what);
        of.map(|(t, _)| t.id.as_str()).collect()
    };
    println!(
        "v{} {} · {} · {} of {} tasks done",
        release.version,
        release.name,
        release.status.as_str(),
        ids(&Doing::Done).len(),
        all.len()
    );
    for (name, what) in [("building", Doing::Working), ("to do", Doing::Todo)] {
        let ids = ids(&what);
        if !ids.is_empty() {
            println!("{name}: {}", ids.join(", "));
        }
    }
    for (task, what) in &all {
        let id = &task.id;
        match what {
            Doing::Asks(text) => {
                println!("\n{id} asks ({}):\n{text}", task.title);
                println!("→ daichi task answer {id} \"…\"");
            }
            Doing::Blocked => {
                println!("\n{id} is blocked ({}):", task.title);
                for b in &task.blocked {
                    println!("{}", b.line());
                }
                println!("→ daichi task answer {id} \"…\"");
            }
            Doing::Stopped => {
                let step = task.step.as_deref().unwrap_or("stopped");
                println!("\n{id} {step} ({})\n→ daichi task run {id}", task.title);
            }
            Doing::Review => {
                println!("\n{id} is built, to look at ({}):", task.title);
                let note = task
                    .sessions
                    .last()
                    .and_then(|s| sessions::load(project, s).ok());
                if let Some(text) = note.and_then(|r| r.last_text) {
                    println!("{text}");
                }
                for (i, item) in task.checklist.iter().enumerate() {
                    let n = i + 1;
                    if !item.done {
                        println!("not ticked: {n}. {}", item.text);
                    } else if task.kind == "preproduction" && !item.approved {
                        println!(
                            "to approve: {n}. {} → daichi task approve {id} {n}",
                            item.text
                        );
                    }
                }
                println!(
                    "→ daichi task accept {id}, or daichi task answer {id} \"<what to change>\""
                );
            }
            Doing::Todo | Doing::Working | Doing::Done => {}
        }
    }
}
