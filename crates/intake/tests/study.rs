//! The study learns other games (doc 24): its task names what was brought, never asks for our
//! docs, and asks to find games first when there is only an idea.

use daichi_intake::study::catalog::{Catalog, ItemKind, ItemQuery};
use daichi_intake::study::files::{AreaLight, Block};
use daichi_intake::{jobs, sources, study};
use daichi_project::init::{InitOptions, init};

#[test]
fn the_study_only_learns_references_and_finds_games_for_an_idea() {
    let dir = tempfile::tempdir().unwrap();
    let project = init(dir.path(), InitOptions::default()).unwrap();
    sources::add_idea(&project, "A cosy candle idle for commuters.").unwrap();

    // Only an idea: find games like it first.
    let task = jobs::study_task(&project, false);
    assert!(
        task.contains("> A cosy candle idle for commuters."),
        "{task}"
    );
    assert!(task.contains("## Find games like it"), "{task}");
    assert!(task.contains("write nothing in `docs/`"), "{task}");
    // The checklist of our docs is Design's now.
    assert!(!task.contains("Checklist"), "{task}");

    // A link was brought: study it, unless the user asked to search too.
    sources::add_url(
        &project,
        "https://play.google.com/store/apps/details?id=com.x.y",
    )
    .unwrap();
    assert!(!jobs::study_task(&project, false).contains("## Find games like it"));
    assert!(jobs::study_task(&project, true).contains("## Find games like it"));

    // Every area is on the checklist; nothing is left out any more.
    assert!(jobs::checklist_text(&project).contains("## Audio"));
    let state = daichi_intake::state(&project);
    assert!(!state.settled && !state.roadmap);
}

/// A store page and the app it fetched, with a study saved under the page and a skeleton.
fn studied_game() -> (tempfile::TempDir, daichi_project::Project, sources::Source) {
    let dir = tempfile::tempdir().unwrap();
    let project = init(dir.path(), InitOptions::default()).unwrap();
    let mut page = sources::add_url(
        &project,
        "https://play.google.com/store/apps/details?id=com.x.y",
    )
    .unwrap();
    let app = sources::Source {
        id: "y-android".to_owned(),
        name: "Y (Android)".to_owned(),
        kind: sources::SourceKind::App,
        ..page.clone()
    };
    sources::save(&project, &app).unwrap();
    page.made.push(app.id.clone());
    sources::save(&project, &page).unwrap();
    let refs = sources::reference_dir(&project);
    let write = |rel: &str, body: &str| {
        let path = refs.join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    };
    let p = &page.id;
    // The study's screenshots, notes, a clip; art and a skeleton in the app.
    write(&format!("{p}/shots/01-home.jpg"), "jpg");
    write(&format!("{p}/shots/02-shop.jpg"), "jpg");
    write(
        &format!("{p}/notes.md"),
        "# Y in a page\n\nPinballs pay candy.\n",
    );
    write(&format!("{p}/media/clips/raid.mp4"), "mp4");
    write("y-android/raw/art/UI/button.png", "png");
    write("y-android/raw/art/Hero/zapup.png", "png");
    write("y-android/in/y.apk", "apk");
    write(
        "y-android/anim/spine/export/drch_Zapup/drch_Zapup.json",
        r#"{ "bones": [] }"#,
    );
    write(
        "y-android/anim/spine/export/drch_Zapup/drch_Zapup.atlas",
        "page.png",
    );
    write(
        "y-android/anim/spine/export/drch_Boss/drch_Boss.json",
        r#"{ "bones": [] }"#,
    );
    write(
        "y-android/anim/spine/export/drch_Boss/drch_Boss.atlas",
        "page.png",
    );
    // What the study learned.
    write(
        &format!("{p}/study/game.json"),
        r#"{ "pitch": "Lane defense with a pinball machine.", "now": "Reading the shop",
             "stats": [ { "label": "Downloads", "value": "10M+" }, { "label": "Rating", "value": 4.6 } ],
             "verdicts": [ { "kind": "good", "text": "Battles never stop", "shot": "shots/01-home.jpg" } ] }"#,
    );
    write(
        &format!("{p}/study/economy.json"),
        r#"{ "status": "learned", "summary": "Pinballs pay candy.",
             "facts": [ { "text": "Candy is 94.6% of landings", "cite": "notes.md" }, "Gems cost money" ],
             "missing": [ "Capsule odds" ],
             "blocks": [
               { "type": "flow", "title": "Pinballs", "sources": [ { "label": "Trees" } ],
                 "sinks": [ { "label": "Candy", "share": 94.6, "cite": "notes.md" } ] },
               { "type": "sankey", "nodes": [] },
               { "type": "curve", "points": [ { "x": 1, "y": "lots" } ] },
               { "type": "annotated", "shot": "shots/02-shop.jpg", "marks": [ { "x": 10, "y": 20, "text": "Offer" } ] }
             ] }"#,
    );
    write(
        &format!("{p}/study/loop.json"),
        r#"{ "status": "reading" }"#,
    );
    write(
        &format!("{p}/study/first-session.json"),
        r#"{ "title": "First 25 minutes", "blocks": [ { "type": "timeline", "unit": "min",
             "items": [ { "at": 19, "label": "1st Purchase Deal", "tag": "offer" } ] } ] }"#,
    );
    write(
        &format!("{p}/study/characters.json"),
        r#"{ "facets": [ "element", "rarity" ],
             "characters": [
               { "name": "Zapup", "group": "Zapup", "step": 1, "rig": "drch_Zapup",
                 "tags": { "element": "Lightning", "rarity": "Blue" }, "text": "Volt Bolt" },
               { "name": "Sprout", "group": "Sprout", "tags": { "element": "Grass", "rarity": "Gold" } },
               { "name": "Zapooch", "group": "Zapup", "step": 2,
                 "tags": { "element": "Lightning", "rarity": "Purple" }, "picture": "shots/01-home.jpg" }
             ] }"#,
    );
    (dir, project, page)
}

/// A store page and the app it fetched are one game; everything it has is found, its study's
/// sections read with their drawings, and what didn't parse is named, not refused.
#[test]
fn a_studied_game_is_one_page_with_everything_it_has() {
    let (_dir, project, page) = studied_game();
    let all = sources::list(&project);
    let games: Vec<&str> = study::games(&all).map(|s| s.id.as_str()).collect();
    assert_eq!(games, vec![page.id.as_str()]);
    let game = all.iter().find(|s| s.id == page.id).unwrap();
    let cat = Catalog::build(&project, &all, game);
    let dir = format!(".daichi/reference/{}", page.id);

    // The card: its first screens, the pitch, what the study is doing, two parts.
    let shot = format!("{dir}/shots/01-home.jpg");
    assert_eq!(cat.card.cover.as_deref(), Some(shot.as_str()));
    assert_eq!(cat.card.shots.len(), 2);
    assert_eq!(cat.card.parts.len(), 2);
    assert_eq!(cat.card.now.as_deref(), Some("Reading the shop"));
    assert_eq!(cat.card.stats[1].value, "4.6");
    assert_eq!(cat.card.lights.len(), 9);

    // The page: nine areas, then the section the study added.
    let page_ = &cat.page;
    assert_eq!(page_.areas.len(), 10);
    assert_eq!(page_.areas[9].name, "First 25 minutes");
    let economy = page_.areas.iter().find(|a| a.id == "economy").unwrap();
    assert_eq!(economy.light, AreaLight::Learned);
    assert_eq!(economy.facts.len(), 2);
    assert_eq!(
        economy.facts[0].at.as_deref(),
        Some(format!("{dir}/notes.md").as_str())
    );
    // The flow and the annotated screen drew; the unknown block and the bad curve are named.
    let kinds: Vec<&str> = economy.blocks.iter().map(Block::kind).collect();
    assert_eq!(kinds, vec!["flow", "annotated"]);
    match &economy.blocks[1] {
        Block::Annotated { shot, .. } => assert_eq!(shot, &format!("{dir}/shots/02-shop.jpg")),
        other => panic!("{other:?}"),
    }
    assert_eq!(page_.problems.len(), 2, "{:?}", page_.problems);
    assert!(
        page_.problems[0].contains("block 2 (sankey)"),
        "{:?}",
        page_.problems
    );
    let loop_ = page_.areas.iter().find(|a| a.id == "loop").unwrap();
    assert_eq!(loop_.light, AreaLight::Reading);
    assert_eq!(page_.head.verdicts[0].shot.as_deref(), Some(shot.as_str()));

    // Every kind of thing, and none from what was brought in as it came (`in/`).
    let count = |k: ItemKind| {
        cat.page
            .counts
            .iter()
            .find(|c| c.kind == k)
            .map_or(0, |c| c.count)
    };
    assert_eq!(count(ItemKind::Screen), 2);
    assert_eq!(count(ItemKind::Art), 2);
    assert_eq!(count(ItemKind::Clip), 1);
    assert_eq!(count(ItemKind::Doc), 1);
    // Three named characters (one with its skeleton) and the skeleton nobody named.
    assert_eq!(count(ItemKind::Character), 4);
    let roster: Vec<&str> = cat
        .page
        .cast
        .first
        .iter()
        .map(|c| c.title.as_str())
        .collect();
    assert_eq!(roster, vec!["Zapup", "Zapooch", "Sprout", "drch Boss"]);
    assert_eq!(cat.page.cast.first[0].rig.as_deref(), Some("drch_Zapup"));
    assert!(cat.items().iter().all(|i| !i.id.contains("/in/")));
}

/// The library: words, a kind, filters; counts per kind and per tag value.
#[test]
fn a_games_things_are_searched_and_filtered() {
    let (_dir, project, page) = studied_game();
    let all = sources::list(&project);
    let game = all.iter().find(|s| s.id == page.id).unwrap();
    let cat = Catalog::build(&project, &all, game);

    let chars = cat.query(&ItemQuery {
        kind: Some(ItemKind::Character),
        ..ItemQuery::default()
    });
    assert_eq!(chars.total, 4);
    // The study's facets first, each value with how many.
    assert_eq!(chars.facets[0].key, "element");
    assert_eq!(chars.facets[0].values[0].value, "Lightning");
    assert_eq!(chars.facets[0].values[0].count, 2);

    let lightning = cat.query(&ItemQuery {
        kind: Some(ItemKind::Character),
        filters: Some([("element".to_owned(), vec!["Lightning".to_owned()])].into()),
        ..ItemQuery::default()
    });
    assert_eq!(lightning.total, 2);

    // Words inside a doc find it; the kinds say where the matches are.
    let found = cat.query(&ItemQuery {
        q: Some("pinballs candy".to_owned()),
        ..ItemQuery::default()
    });
    assert_eq!(found.total, 1, "{:?}", found.items);
    assert_eq!(found.items[0].kind, ItemKind::Doc);
    assert_eq!(found.items[0].title, "Y in a page");

    // Pages.
    let art = cat.query(&ItemQuery {
        kind: Some(ItemKind::Art),
        offset: Some(1),
        limit: Some(1),
        ..ItemQuery::default()
    });
    assert_eq!((art.total, art.items.len()), (2, 1));
}

/// The first Study's files move into `study/` once.
#[test]
fn a_first_study_moves_into_its_study_folder() {
    let dir = tempfile::tempdir().unwrap();
    let project = init(dir.path(), InitOptions::default()).unwrap();
    let game = sources::add_url(&project, "https://example.com/rocks").unwrap();
    let folder = sources::reference_dir(&project).join(&game.id);
    std::fs::write(
        folder.join("xray.json"),
        r#"{ "now": "Reading", "areas": { "economy": { "status": "learned", "summary": "Stars.",
             "facts": [ "Gems cost money" ] } } }"#,
    )
    .unwrap();
    std::fs::write(
        folder.join("characters.json"),
        r#"{ "kid_1": { "name": "Cloud kid", "role": "player" } }"#,
    )
    .unwrap();
    let all = sources::list(&project);
    let cat = Catalog::build(&project, &all, &all[0]);
    let economy = cat.page.areas.iter().find(|a| a.id == "economy").unwrap();
    assert_eq!(economy.summary.as_deref(), Some("Stars."));
    assert_eq!(cat.card.now.as_deref(), Some("Reading"));
    assert!(!folder.join("xray.json").exists() && !folder.join("characters.json").exists());
    let roster: serde_json::Value = serde_json::from_str(
        &std::fs::read_to_string(folder.join("study/characters.json")).unwrap(),
    )
    .unwrap();
    assert_eq!(roster["characters"][0]["name"], "Cloud kid");
    assert_eq!(roster["characters"][0]["tags"]["role"], "player");
}
