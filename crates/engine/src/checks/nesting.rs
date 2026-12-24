//! Nested actors may not loop (plan doc 25 C2, Part F): `hero` holding `sword` holding `hero`
//! would build forever. The actors are a list of edges (actor → the actors its tree names) plus a
//! loop check. A loop is a Refs error, and a content save that would make one is refused.

use std::collections::{BTreeMap, BTreeSet};

use daichi_project::Project;
use daichi_project::content::{ContentKind, classify_file};
use serde_json::Value;

use super::{Issue, Severity};
use crate::content_files;

/// Actor id → the actor refs its tree names (`sword`, `kit/button`).
pub type Graph = BTreeMap<String, BTreeSet<String>>;

/// The ref a content file's actor is named by (`src/hero.actor.json` → `hero`, a kit component →
/// `kit/button`), by the file's edit name. `None` for other files.
#[must_use]
pub fn actor_key(file: &str) -> Option<String> {
    let file = classify_file(file)?;
    key_of(file.kind, &file.id?)
}

fn key_of(kind: ContentKind, id: &str) -> Option<String> {
    match kind {
        ContentKind::Actor => Some(id.to_owned()),
        ContentKind::Component => Some(format!("kit/{id}")),
        _ => None,
    }
}

/// Every actor ref a file's tree names (`actor` on nodes, `repeat.actor`).
#[must_use]
pub fn refs_in(json: &Value) -> BTreeSet<String> {
    fn walk(v: &Value, out: &mut BTreeSet<String>) {
        match v {
            Value::Object(o) => {
                if let Some(Value::String(a)) = o.get("actor") {
                    if !a.is_empty() {
                        out.insert(a.clone());
                    }
                }
                for child in o.values() {
                    walk(child, out);
                }
            }
            Value::Array(a) => a.iter().for_each(|c| walk(c, out)),
            _ => {}
        }
    }
    let mut out = BTreeSet::new();
    if let Some(root) = json.get("root") {
        walk(root, &mut out);
    }
    out
}

/// Every actor of the game by its key, with its file.
fn actors(project: &Project) -> BTreeMap<String, String> {
    let owned = content_files::owned(project);
    [ContentKind::Actor, ContentKind::Component]
        .into_iter()
        .flat_map(|kind| {
            content_files::list_in(project, &owned, kind)
                .into_iter()
                .filter_map(move |(id, path)| Some((key_of(kind, &id)?, path)))
        })
        .collect()
}

/// The game's actor graph.
#[must_use]
pub fn graph(project: &Project) -> Graph {
    actors(project)
        .into_iter()
        .map(|(key, path)| (key, refs_in(&content_files::read(project, &path))))
        .collect()
}

/// A loop through `start`, as the path `start → … → start`.
#[must_use]
pub fn loop_through(graph: &Graph, start: &str) -> Option<Vec<String>> {
    fn dfs(
        graph: &Graph,
        at: &str,
        start: &str,
        path: &mut Vec<String>,
        seen: &mut BTreeSet<String>,
    ) -> bool {
        for next in graph.get(at).into_iter().flatten() {
            if next == start {
                path.push(next.clone());
                return true;
            }
            if seen.insert(next.clone()) {
                path.push(next.clone());
                if dfs(graph, next, start, path, seen) {
                    return true;
                }
                path.pop();
            }
        }
        false
    }
    let mut path = vec![start.to_owned()];
    let mut seen = BTreeSet::from([start.to_owned()]);
    dfs(graph, start, start, &mut path, &mut seen).then_some(path)
}

/// Every distinct loop, each once (named from its smallest actor).
#[must_use]
pub fn loops(graph: &Graph) -> Vec<Vec<String>> {
    let mut found: Vec<Vec<String>> = Vec::new();
    let mut covered = BTreeSet::new();
    for key in graph.keys() {
        if covered.contains(key) {
            continue;
        }
        if let Some(path) = loop_through(graph, key) {
            covered.extend(path.iter().cloned());
            found.push(path);
        }
    }
    found
}

/// `hero → sword → hero`.
#[must_use]
pub fn describe(path: &[String]) -> String {
    path.join(" → ")
}

/// The loop saving `candidate` as content file `file` would make, if any.
#[must_use]
pub fn would_loop(project: &Project, file: &str, candidate: &Value) -> Option<Vec<String>> {
    let key = actor_key(file)?;
    let refs = refs_in(candidate);
    if refs.is_empty() {
        return None;
    }
    let mut graph = graph(project);
    graph.insert(key.clone(), refs);
    loop_through(&graph, &key)
}

/// Refs findings: one error per actor loop.
#[must_use]
pub fn findings(project: &Project) -> Vec<Issue> {
    let files = actors(project);
    loops(&graph(project))
        .into_iter()
        .map(|path| {
            let first = &path[0];
            Issue {
                severity: Severity::Error,
                code: "actor.loop".into(),
                message: format!("actors nest in a loop: {}", describe(&path)),
                path: files.get(first).cloned(),
                r#ref: Some(format!("actor:{first}")),
                ..Issue::default()
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn finds_and_refuses_loops() {
        let dir = tempfile::tempdir().unwrap();
        let project =
            daichi_project::init::init(dir.path(), daichi_project::init::InitOptions::default())
                .unwrap();
        let write = |id: &str, json: &Value| {
            let path = dir.path().join(format!("src/actors/{id}.actor.json"));
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, json.to_string()).unwrap();
        };
        write(
            "hero",
            &json!({ "root": { "type": "group", "children": [{ "actor": "sword" }] } }),
        );
        write(
            "sword",
            &json!({ "root": { "type": "sprite", "children": [{ "actor": "gem" }] } }),
        );
        write("gem", &json!({ "root": { "type": "sprite" } }));
        assert_eq!(loops(&graph(&project)), Vec::<Vec<String>>::new());
        assert_eq!(actor_key("/src/a.scene.json"), None);

        // Saving the gem with a hero inside would close the loop.
        let bad = json!({ "root": { "actor": "hero" } });
        let path = would_loop(&project, "/src/actors/gem.actor.json", &bad).unwrap();
        assert_eq!(describe(&path), "gem → hero → sword → gem");
        assert!(would_loop(&project, "/src/a.scene.json", &bad).is_none());

        // On disk, it's a finding (named once), at the file it starts from.
        write("gem", &bad);
        let found = findings(&project);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].path.as_deref(), Some("src/actors/gem.actor.json"));

        // An actor naming itself.
        let me = json!({ "root": { "repeat": { "each": "@x", "actor": "me" } } });
        assert_eq!(
            describe(&would_loop(&project, "/src/actors/me.actor.json", &me).unwrap()),
            "me → me"
        );
    }
}
