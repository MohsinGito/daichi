//! The `@` picker's search: ids and titles, every kind, best match first.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use daichi_index::Index;

fn write(root: &Path, rel: &str, text: &str) {
    let path = root.join(rel);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn refs(index: &Index, query: &str) -> Vec<String> {
    index
        .search(query, &[], 20)
        .unwrap()
        .into_iter()
        .map(|i| i.r#ref)
        .collect()
}

#[test]
fn finds_plans_art_and_content_by_id_and_title() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    write(
        root,
        ".daichi/releases/v0-1/release.md",
        "---\nid: v0-1\nname: First fights\n---\n## Features\n### combat · Fight back\n",
    );
    write(
        root,
        ".daichi/releases/v0-1/tasks/shop-screen.md",
        "---\ntitle: Build the shop\nstatus: todo\n---\n",
    );
    write(
        root,
        ".daichi/art/gem/request.md",
        "---\ntitle: Gem icon\n---\nA gem.\n",
    );
    write(
        root,
        "src/ui/shop.screen.json",
        r#"{ "root": { "name": "Shop" } }"#,
    );
    write(
        root,
        "src/events.tuning.json",
        r#"{ "name": "Event calendar" }"#,
    );
    let mut index =
        Index::open_at(root, &root.join(".daichi/local/index.db"), Arc::default()).unwrap();
    index.refresh().unwrap();

    assert_eq!(refs(&index, "shop")[..2], ["ui:shop", "task:shop-screen"]);
    assert_eq!(refs(&index, "fight"), ["feature:combat", "release:v0-1"]);
    assert_eq!(refs(&index, "gem"), ["art:gem"]);
    assert_eq!(refs(&index, "calendar"), ["config:events"]);
    assert_eq!(refs(&index, "build shop"), ["task:shop-screen"]);
    assert_eq!(refs(&index, "ui:sh"), ["ui:shop"]);
    assert_eq!(refs(&index, "zzz"), Vec::<String>::new());
    assert_eq!(refs(&index, "").len(), 6);
}

#[test]
fn items_say_which_scenario_shows_them_without_reading_every_ref() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    write(root, "src/ui/shop.screen.json", r#"{ "see": "shop-open" }"#);
    write(root, "src/ui/menu.screen.json", "{}");
    let db = root.join("index.db");
    let mut index = Index::open_at(root, &db, Arc::default()).unwrap();
    index.refresh().unwrap();
    let see: Vec<_> = index
        .items(&["ui"])
        .unwrap()
        .into_iter()
        .map(|i| (i.item.id, i.see))
        .collect();
    assert_eq!(
        see,
        [
            ("menu".to_owned(), None),
            ("shop".to_owned(), Some("shop-open".to_owned())),
        ]
    );

    // A big game has 100,000s of refs, and this runs for every item each time a file is saved.
    let plan: String = rusqlite::Connection::open(&db)
        .unwrap()
        .query_row(
            "EXPLAIN QUERY PLAN SELECT id FROM refs WHERE from_ref = 'ui:shop' AND kind = 'scenario'",
            [],
            |r| r.get(3),
        )
        .unwrap();
    assert!(plan.contains("refs_from"), "{plan}");
}
