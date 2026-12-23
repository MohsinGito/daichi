//! `daichi task`: release tasks from the terminal (doc 23). Agents tick
//! checklist items with evidence; people (and scripts) list, add and move tasks.
//! `daichi card …` still works as `daichi task …`.

use anyhow::{Result, bail};
use clap::Subcommand;
use daichi_engine::releases::edit::{self, NewTask, TaskPatch};
use daichi_engine::releases::{self, Release, Task, TaskStatus};
use daichi_engine::sessions::{self, SessionRecord};
use serde_json::json;

use crate::agent::{ProjectArgs, open_project, print_json};
use crate::daemon_client;

#[derive(Debug, Subcommand)]
pub enum TaskCommand {
    /// List the current release's tasks by column (or another release's).
    List {
        /// Only this status: todo, building, review, done.
        #[arg(long)]
        status: Option<String>,
        /// This release id (`v0-3`) instead of the current one.
        #[arg(long)]
        release: Option<String>,
    },
    /// Print one task: why, checklist (numbered for `tick`), touches. With N, only item N in full.
    Show { id: String, item: Option<u32> },
    /// What tasks ask a tab to make (checklist items tagged `[art]`, `[animation]`, `[feel]`,
    /// `[ui]`): one line each, `<task> <n>` for `show` and `tick`. No tab: counts per tab.
    Requests {
        /// art, animation, feel or ui.
        tab: Option<String>,
        /// Also the made ones, with what they were made as.
        #[arg(long)]
        made: bool,
    },
    /// Add a task from one sentence to the current release (or --release).
    New {
        #[arg(required = true, num_args = 1..)]
        title: Vec<String>,
        /// feature, polish, fix, content, art or tech (just an icon).
        #[arg(long)]
        kind: Option<String>,
        #[arg(long)]
        release: Option<String>,
        /// The feature it builds.
        #[arg(long)]
        feature: Option<String>,
    },
    /// Tick checklist item N (1-based).
    Tick {
        id: String,
        item: u32,
        /// What you made or how you saw it work, kept on the item.
        #[arg(long, short, default_value = "")]
        evidence: String,
    },
    /// Untick checklist item N.
    Untick { id: String, item: u32 },
    /// Move a task to another column (todo, building, review, done).
    Move { id: String, status: String },
    /// Record what only the user can fix (a key, an account, a file, a decision), then carry on
    /// with the rest and run `daichi done`. The Board lists it under Blocked.
    Block {
        id: String,
        /// What is missing and what it holds back.
        #[arg(required = true, num_args = 1..)]
        text: Vec<String>,
        /// What the user does to fix it.
        #[arg(long)]
        fix: Option<String>,
        /// For a decision: the answer you would pick and what it is based on.
        #[arg(long)]
        suggest: Option<String>,
    },
    /// Print the doc 25 A9 measurement row for a task (sessions, retries, tokens, cost, trace
    /// report) as Markdown, for PROGRESS.md.
    Measure {
        id: String,
        /// Which arm it was built in: `plain` or `plugin-first` (Settings › authoring).
        #[arg(long, default_value = "plain")]
        arm: String,
        /// Print the table header too.
        #[arg(long)]
        header: bool,
    },
    /// Have agents build these tasks now, or go on where they stopped: any task, whatever the
    /// queue is doing.
    Run {
        #[arg(required = true)]
        ids: Vec<String>,
    },
    /// Stop the agents on these tasks. What they made stays; `run` goes on from there.
    Stop {
        #[arg(required = true)]
        ids: Vec<String>,
    },
    /// Answer a task's agent for the user: its question, what it's blocked on, or what to change
    /// in what it built. It goes on with your answer, which stays on the task as a comment.
    Answer {
        id: String,
        #[arg(required = true, num_args = 1..)]
        text: Vec<String>,
    },
    /// Approve what item N made (a Pre-production picture, a request) for the user.
    Approve { id: String, item: u32 },
    /// Accept built tasks (in review) for the user: they're done.
    Accept {
        #[arg(required = true)]
        ids: Vec<String>,
    },
    /// Leave a comment on a task.
    Comment {
        id: String,
        #[arg(required = true, num_args = 1..)]
        text: Vec<String>,
    },
}

fn line(task: &Task) -> String {
    let progress = if task.checklist.is_empty() {
        String::new()
    } else {
        format!("  {}/{}", task.ticked(), task.checklist.len())
    };
    let after = if task.after.is_empty() {
        String::new()
    } else {
        format!("  after: {}", task.after.join(", "))
    };
    format!(
        "{:<24} {:<8} {:<14} {}{progress}{after}",
        task.id,
        task.kind,
        task.feature.as_deref().unwrap_or("-"),
        task.title
    )
}

/// The release `id`, or the current one.
pub(crate) fn pick_release(project: &daichi_project::Project, id: Option<&str>) -> Result<Release> {
    if let Some(id) = id {
        return Ok(releases::load_release(project, id)?);
    }
    let state = releases::load(project)?;
    let Some(current) = state.current else {
        bail!("no releases yet: add one with `daichi release new \"v0.1 Prototype\"`");
    };
    Ok(releases::load_release(project, &current)?)
}

/// Runs a task command. `Ok(false)` means the command ran but its check failed (exit 1).
#[allow(clippy::too_many_lines)]
pub fn cmd_task(args: &ProjectArgs, command: TaskCommand) -> Result<bool> {
    let project = open_project(args)?;
    match command {
        TaskCommand::List { status, release } => {
            let release = pick_release(&project, release.as_deref())?;
            let status = status
                .as_deref()
                .map(|s| TaskStatus::parse(s).ok_or_else(|| anyhow::anyhow!("unknown status {s}")))
                .transpose()?;
            let tasks: Vec<&Task> = release
                .tasks
                .iter()
                .filter(|t| status.is_none_or(|s| t.status == s))
                .collect();
            if args.json {
                print_json(&tasks)?;
                return Ok(true);
            }
            println!(
                "v{} {} · {}",
                release.version,
                release.name,
                release.status.as_str()
            );
            if tasks.is_empty() {
                println!("no tasks");
            }
            for s in [
                TaskStatus::Todo,
                TaskStatus::Building,
                TaskStatus::Review,
                TaskStatus::Done,
            ] {
                let mine: Vec<_> = tasks.iter().filter(|t| t.status == s).collect();
                if mine.is_empty() {
                    continue;
                }
                println!("{}", s.as_str());
                for t in mine {
                    println!("  {}", line(t));
                }
            }
            if status.is_none() {
                print_rounds(&release);
            }
        }
        TaskCommand::Show { id, item: Some(n) } => {
            let task = releases::load_task(&project, &id)?;
            let Some(item) = usize::try_from(n)
                .ok()
                .and_then(|n| n.checked_sub(1))
                .and_then(|i| task.checklist.get(i))
            else {
                bail!(
                    "{id} has {} checklist items; there is no item {n}",
                    task.checklist.len()
                );
            };
            if args.json {
                print_json(item)?;
                return Ok(true);
            }
            println!(
                "{id} {n} · {} · {} · {}",
                task.title,
                task.release,
                task.status.as_str()
            );
            println!(
                "[{}] {}{}",
                if item.done { "x" } else { " " },
                item.section
                    .as_deref()
                    .map(|s| format!("[{s}] "))
                    .unwrap_or_default(),
                item.text
            );
            if let Some(w) = &item.done_when {
                println!("done when: {w}");
            }
            if let Some(e) = item.evidence.as_deref().filter(|_| item.done) {
                println!("made: {e}");
            }
            if item.section.is_some() {
                let at = releases::sketch_path(std::path::Path::new(&task.path), n as usize);
                let state = if item.sketch.is_some() {
                    "sketch"
                } else {
                    "no sketch yet"
                };
                println!("{state} (its card's picture): {}", at.display());
                let at = releases::brief_path(std::path::Path::new(&task.path), n as usize);
                match &item.brief {
                    Some(brief) => println!("\n{brief}\n"),
                    None => println!("no brief yet (the full request): {}", at.display()),
                }
                if !item.references.is_empty() {
                    println!("references:");
                    for r in &item.references {
                        match &r.note {
                            Some(note) => println!("- {} — {note}", r.at),
                            None => println!("- {}", r.at),
                        }
                    }
                }
            }
            println!("The whole task (why, the build's items, other tabs'): daichi task show {id}");
        }
        TaskCommand::Requests { tab, made } => {
            let roadmap = releases::load_roadmap(&project)?;
            let all = releases::load_releases(&project, &roadmap);
            let list = releases::requests(&all, tab.as_deref());
            if args.json {
                let rows: Vec<_> = list
                    .iter()
                    .filter(|r| made || !r.item.done)
                    .map(|r| {
                        serde_json::json!({
                            "task": r.task.id, "n": r.n, "release": r.release.id,
                            "section": r.item.section, "text": r.item.text,
                            "doneWhen": r.item.done_when, "done": r.item.done,
                            "evidence": r.item.evidence,
                        })
                    })
                    .collect();
                print_json(&rows)?;
                return Ok(true);
            }
            let Some(tab) = tab else {
                let mut counts: Vec<(String, usize, usize)> = Vec::new();
                for r in &list {
                    let s = releases::request_section(r.item.section.as_deref().unwrap_or(""));
                    let i = counts.iter().position(|c| c.0 == s).unwrap_or_else(|| {
                        counts.push((s, 0, 0));
                        counts.len() - 1
                    });
                    if r.item.done {
                        counts[i].2 += 1;
                    } else {
                        counts[i].1 += 1;
                    }
                }
                if counts.is_empty() {
                    println!("no task asks a tab for anything");
                }
                for (s, open, done) in counts {
                    println!("{s}: {open} not made, {done} made");
                }
                println!("List one: daichi task requests <tab>");
                return Ok(true);
            };
            let open = list.iter().filter(|r| !r.item.done).count();
            let shown: Vec<_> = list.iter().filter(|r| made || !r.item.done).collect();
            let key = |r: &releases::Request<'_>| format!("{} {}", r.task.id, r.n);
            let width = shown.iter().map(|r| key(r).len()).max().unwrap_or(0);
            println!("{} · {open} not made yet", releases::request_section(&tab));
            for r in shown {
                let made_as = r
                    .item
                    .evidence
                    .as_deref()
                    .filter(|_| r.item.done)
                    .map(|e| format!(" · made: {e}"))
                    .unwrap_or_default();
                println!(
                    "{} {:<width$}  {}{made_as}",
                    if r.item.done { "x" } else { "-" },
                    key(r),
                    clip(&r.item.text, 90)
                );
            }
            println!(
                "One in full: daichi task show <task> <n>. Made it: daichi task tick <task> <n> --evidence \"<what you made>\""
            );
        }
        TaskCommand::Show { id, item: None } => {
            let task = releases::load_task(&project, &id)?;
            if args.json {
                print_json(&task)?;
                return Ok(true);
            }
            println!(
                "{} · {} · {} · {}",
                task.title,
                task.status.as_str(),
                task.release,
                task.path
            );
            if let Some(f) = &task.feature {
                println!("feature: {f}");
            }
            if !task.after.is_empty() {
                println!("after: {}", task.after.join(", "));
            }
            if !task.why.is_empty() {
                println!("why: {}", task.why);
            }
            for (i, item) in task.checklist.iter().enumerate() {
                let mark = if item.done { "x" } else { " " };
                let tag = item
                    .section
                    .as_deref()
                    .map(|s| format!("[{s}] "))
                    .unwrap_or_default();
                let when = item
                    .done_when
                    .as_deref()
                    .map(|w| format!(" · done when: {w}"))
                    .unwrap_or_default();
                let evidence = item
                    .evidence
                    .as_deref()
                    .filter(|_| item.done)
                    .map(|e| format!(" · evidence: {e}"))
                    .unwrap_or_default();
                println!("{}. [{mark}] {tag}{}{when}{evidence}", i + 1, item.text);
            }
            if !task.touches.is_empty() {
                println!("touches: {}", task.touches.join(", "));
            }
            if !task.directions.is_empty() {
                let registry = daichi_engine::sections::Registry::load(&project);
                let skills: Vec<String> = task
                    .directions
                    .iter()
                    .map(|d| {
                        format!(
                            "{d} (skill `{}`)",
                            daichi_engine::skills::skill_name(&registry, d)
                        )
                    })
                    .collect();
                println!("directions: {}", skills.join(", "));
            }
            if !task.recipes.is_empty() {
                println!(
                    "recipes: {} (`daichi recipe show <recipe>`)",
                    task.recipes.join(", ")
                );
            }
            for b in &task.blocked {
                match &b.fix {
                    Some(fix) => println!("blocked: {} · fix: {fix}", b.text),
                    None => println!("blocked: {}", b.text),
                }
            }
            let active: Vec<String> = releases::done_items(&project)
                .into_iter()
                .filter(|d| !task.done_off.contains(d))
                .collect();
            if !active.is_empty() {
                println!("done card: {}", active.join(" | "));
            }
        }
        TaskCommand::New {
            title,
            kind,
            release,
            feature,
        } => {
            let release = pick_release(&project, release.as_deref())?;
            let task = edit::create_task(
                &project,
                &release.id,
                &NewTask {
                    title: title.join(" "),
                    kind,
                    feature,
                    ..NewTask::default()
                },
            )?;
            if args.json {
                print_json(&task)?;
            } else {
                println!(
                    "added {} ({}) to v{} To do",
                    task.id, task.kind, release.version
                );
            }
        }
        TaskCommand::Tick { id, item, evidence } => {
            let outcome = edit::tick(&project, &id, item, true, &evidence)?;
            if args.json {
                print_json(&outcome)?;
            } else {
                println!("ticked {item}. {}", outcome.text);
            }
        }
        TaskCommand::Block {
            id,
            text,
            fix,
            suggest,
        } => {
            let task = edit::block(
                &project,
                &id,
                &text.join(" "),
                fix.as_deref(),
                suggest.as_deref(),
            )?;
            println!(
                "{} blocker{} on {}: carry on with the rest, then run daichi done",
                task.blocked.len(),
                if task.blocked.len() == 1 { "" } else { "s" },
                task.id
            );
        }
        TaskCommand::Untick { id, item } => {
            let outcome = edit::tick(&project, &id, item, false, "")?;
            println!("unticked {item}. {}", outcome.text);
        }
        TaskCommand::Move { id, status } => {
            let Some(status) = TaskStatus::parse(&status) else {
                bail!("unknown status {status}: use todo, building, review or done");
            };
            let task = edit::update(
                &project,
                &id,
                &TaskPatch {
                    status: Some(status),
                    ..TaskPatch::default()
                },
            )?;
            println!("{} → {}", task.id, task.status.as_str());
        }
        TaskCommand::Measure { id, arm, header } => {
            let task = releases::load_task(&project, &id)?;
            if header {
                println!("{}", releases::trace::MEASURE_HEADER);
            }
            println!("{}", releases::trace::measure_row(&project, &task, &arm));
        }
        TaskCommand::Run { ids } => {
            let at = daemon_client::open_project(project.root())?;
            for id in ids {
                daemon_client::call("task.resume", &json!({ "project": at, "id": id }))?;
                println!("{id}: an agent is on it");
            }
        }
        TaskCommand::Stop { ids } => {
            let at = daemon_client::open_project(project.root())?;
            for id in ids {
                let task = releases::load_task(&project, &id)?;
                let Some(session) = working(&project, &task) else {
                    println!("{id}: no agent is on it");
                    continue;
                };
                daemon_client::call(
                    "session.stop",
                    &json!({ "project": at, "id": session.id, "by": me() }),
                )?;
                println!("{id}: stopped");
            }
        }
        TaskCommand::Answer { id, text } => {
            let task = releases::load_task(&project, &id)?;
            if !matches!(task.status, TaskStatus::Building | TaskStatus::Review) {
                bail!(
                    "{id} is in {}: no agent waits for an answer there (`daichi task run {id}` starts one)",
                    task.status.as_str()
                );
            }
            let at = daemon_client::open_project(project.root())?;
            let text = text.join(" ");
            if task.blocked.is_empty() {
                let params = json!({ "project": at, "id": id, "text": text, "by": me() });
                daemon_client::call("task.comment", &params)?;
            } else {
                let params = json!({ "project": at, "id": id, "note": text, "by": me() });
                daemon_client::call("task.unblock", &params)?;
            }
            println!("{id}: its agent goes on with your answer");
        }
        TaskCommand::Approve { id, item } => {
            let at = daemon_client::open_project(project.root())?;
            daemon_client::call(
                "task.approve",
                &json!({ "project": at, "id": id, "item": item }),
            )?;
            println!("{id}: item {item} approved");
        }
        TaskCommand::Accept { ids } => {
            let at = daemon_client::open_project(project.root())?;
            for id in ids {
                daemon_client::call("task.accept", &json!({ "project": at, "id": id }))?;
                println!("{id}: accepted");
            }
        }
        TaskCommand::Comment { id, text } => {
            edit::comment(&project, &id, "you", &text.join(" "))?;
            println!("commented on {id}");
        }
    }
    Ok(true)
}

/// The agent session running this command; `None` is the user in their own terminal.
fn me() -> Option<String> {
    std::env::var("DAICHI_SESSION").ok()
}

/// The session of the agent working on `task` now.
pub(crate) fn working(project: &daichi_project::Project, task: &Task) -> Option<SessionRecord> {
    let record = sessions::load(project, task.sessions.last()?).ok()?;
    record.status.is_active().then_some(record)
}

/// How the tasks still to build line up: each round can build at the same time.
fn print_rounds(release: &Release) {
    let rounds = releases::dag::rounds(&release.tasks);
    if rounds.len() < 2 {
        return;
    }
    println!(
        "builds in {} rounds, at most {} at once (from `after:` and `touches`)",
        rounds.len(),
        release.parallel
    );
    for (i, round) in rounds.iter().enumerate() {
        let ids: Vec<&str> = round.iter().map(|t| t.id.as_str()).collect();
        println!("  {}. {}", i + 1, ids.join(", "));
    }
}

/// The first `max` characters of `s`, with `…` when cut.
pub(crate) fn clip(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_owned();
    }
    let cut: String = s.chars().take(max - 1).collect();
    format!("{}…", cut.trim_end())
}

/// Made from a request's agent (`DAICHI_SESSION` works for a request): it waits in the request,
/// out of its tab, until the user approves.
pub fn made_for_request(project: &daichi_project::Project, made: &str) {
    let Ok(session) = std::env::var("DAICHI_SESSION") else {
        return;
    };
    if let Some((task, n)) = daichi_engine::releases::edit::session_request(project, &session) {
        let _ = daichi_engine::releases::edit::add_made(project, &task, n, made);
    }
}
