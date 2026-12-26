//! Task order may not loop (plan doc 25 Part F): `after:` names the tasks that must be built
//! first, so `Streaks → Push opt-in → Streaks` would never run. The tasks are a list of edges
//! plus the same loop check nested actors use. Saving a loop is refused and names it; a loop an
//! agent wrote into the files is a Refs error. What may run side by side is decided here too.

use daichi_project::Project;

use super::{Task, TaskStatus};
use crate::checks::nesting::{Graph, loop_through, loops};
use crate::checks::{Issue, Severity};

/// Task id → the ids in its `after:`.
#[must_use]
pub fn graph(tasks: &[Task]) -> Graph {
    tasks
        .iter()
        .map(|t| (t.id.clone(), t.after.iter().cloned().collect()))
        .collect()
}

/// The loop giving task `id` this `after:` would make, as `id → … → id`.
#[must_use]
pub fn would_loop(tasks: &[Task], id: &str, after: &[String]) -> Option<Vec<String>> {
    let mut graph = graph(tasks);
    graph.insert(id.to_owned(), after.iter().cloned().collect());
    loop_through(&graph, id)
}

/// `Streaks → Push opt-in → Streaks`: the loop by task titles.
#[must_use]
pub fn describe(tasks: &[Task], path: &[String]) -> String {
    path.iter()
        .map(|id| {
            tasks
                .iter()
                .find(|t| &t.id == id)
                .map_or(id.as_str(), |t| t.title.as_str())
        })
        .collect::<Vec<_>>()
        .join(" → ")
}

/// Two tasks may run side by side when neither's `touches` is empty and they share none.
#[must_use]
pub fn overlaps(a: &Task, b: &Task) -> bool {
    a.touches.is_empty() || b.touches.is_empty() || a.touches.iter().any(|t| b.touches.contains(t))
}

/// How the tasks still to build would go with no limit on how many run at once: each round is
/// what can go together once the rounds before it are built.
#[must_use]
pub fn rounds(tasks: &[Task]) -> Vec<Vec<&Task>> {
    let mut left: Vec<&Task> = tasks
        .iter()
        .filter(|t| matches!(t.status, TaskStatus::Todo | TaskStatus::Building))
        .collect();
    let mut out = Vec::new();
    while !left.is_empty() {
        let mut round: Vec<&Task> = Vec::new();
        for &t in &left {
            let waits = t.after.iter().any(|a| left.iter().any(|l| &l.id == a));
            if !waits && !round.iter().any(|r| overlaps(r, t)) {
                round.push(t);
            }
        }
        // Only a loop is left (a Refs error of its own).
        if round.is_empty() {
            break;
        }
        left.retain(|t| !round.iter().any(|r| r.id == t.id));
        out.push(round);
    }
    out
}

/// Refs findings: one error per loop in the task files.
#[must_use]
pub fn findings(project: &Project) -> Vec<Issue> {
    let tasks = super::load_tasks(project);
    loops(&graph(&tasks))
        .into_iter()
        .map(|path| {
            let first = tasks.iter().find(|t| t.id == path[0]);
            Issue {
                severity: Severity::Error,
                code: "task.loop".into(),
                message: format!("tasks wait for each other: {}", describe(&tasks, &path)),
                path: first.map(|t| t.path.clone()),
                r#ref: Some(format!("task:{}", path[0])),
                ..Issue::default()
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn task(id: &str, title: &str, after: &[&str]) -> Task {
        let mut t = super::super::parse_task(
            id,
            "v0-1",
            &format!("---\ntitle: {title}\n---\n"),
            String::new(),
        );
        t.after = after.iter().map(|s| (*s).to_owned()).collect();
        t
    }

    #[test]
    fn rounds_hold_what_can_run_together() {
        let touching = |id: &str, after: &[&str], touches: &[&str]| {
            let mut t = task(id, id, after);
            t.touches = touches.iter().map(|s| (*s).to_owned()).collect();
            t
        };
        let mut built = touching("built", &[], &["ui:a"]);
        built.status = TaskStatus::Review;
        let tasks = vec![
            built,
            touching("shop", &["built"], &["ui:shop"]),
            touching("bag", &["built"], &["ui:bag"]),
            touching("prices", &["built"], &["ui:shop"]),
            touching("tidy", &["shop", "bag", "prices"], &[]),
            touching("loop", &["loop"], &["ui:z"]),
        ];
        let ids: Vec<Vec<&str>> = rounds(&tasks)
            .iter()
            .map(|r| r.iter().map(|t| t.id.as_str()).collect())
            .collect();
        assert_eq!(ids, [vec!["shop", "bag"], vec!["prices"], vec!["tidy"]]);
    }

    #[test]
    fn refuses_a_loop_and_names_it() {
        let tasks = vec![
            task("streaks", "Streaks", &[]),
            task("push", "Push opt-in", &["streaks"]),
            task("shop", "Shop", &["push"]),
        ];
        assert!(would_loop(&tasks, "shop", &["push".into()]).is_none());
        let path = would_loop(&tasks, "streaks", &["shop".into()]).unwrap();
        assert_eq!(
            describe(&tasks, &path),
            "Streaks → Shop → Push opt-in → Streaks"
        );
        assert!(would_loop(&tasks, "streaks", &["streaks".into()]).is_some());
    }
}
