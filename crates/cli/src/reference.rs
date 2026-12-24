//! `daichi ref`: how agents decode a source when they need it and read its tables without
//! reading them whole (doc 15), and `daichi doctor`: the tools intake uses.

use std::fmt::Write as _;
use std::path::PathBuf;

use anyhow::{Context as _, Result, bail};
use clap::Subcommand;
use daichi_intake::study::catalog::{Catalog, ItemKind, ItemQuery};
use daichi_intake::study::files::Block;
use daichi_intake::{fetch, sources, study, tables};
use serde_json::Value;

use crate::agent::{ProjectArgs, open_project, print_json};

#[derive(Debug, Subcommand)]
pub enum RefCommand {
    /// Decode a source on demand (free): an app's tables and art, a video's contact sheets, a
    /// PDF's text, a page's text, a folder's docs. Writes to `.daichi/reference/<source>/`.
    Decode {
        /// The source id.
        source: String,
        /// Same-site pages to follow from a wiki link (it says how many more there are).
        #[arg(long, default_value_t = 30)]
        wiki_pages: usize,
    },
    /// Get a link's app (free first): finds the game on Google Play and the App Store, then
    /// tries the ways in order (mirror, anonymous Play, the user's accounts, a phone) until one
    /// works. A web page with no store app that is a game (Poki, itch.io, its site) has its files
    /// saved instead. Each copy becomes its own app source. If a line says `ask`, tell the user
    /// what it needs.
    Fetch {
        /// A link (store page, appmagic, wiki, the game's site, a web game) or a link source id.
        #[arg(required_unless_present_any = ["ways", "check"])]
        target: Option<String>,
        /// One way by id, even if it broke lately (see --ways).
        #[arg(long)]
        via: Option<String>,
        /// Only `android`, `ios` or `web` (`web` saves a site's browser build even when it has
        /// store apps too).
        #[arg(long)]
        platform: Option<String>,
        /// An old version: a version code or name (play-anon, play-account, appstore).
        #[arg(long)]
        version: Option<String>,
        /// Fetch a platform again even when a copy is here.
        #[arg(long)]
        again: bool,
        /// Decode each new copy right away.
        #[arg(long)]
        decode: bool,
        /// List every way: its tool, what it needs and how it did lately.
        #[arg(long)]
        ways: bool,
        /// Check each way works today (a details call for a small app, no download).
        #[arg(long)]
        check: bool,
    },
    /// What a source is and how big, before you read it: where it is, its files and docs, and
    /// what a decode made (sections, tables, images). Every source when none is given.
    Status {
        /// The source id.
        source: Option<String>,
    },
    /// The study's checklist: per area, the overview files the tabs read (and whether each is
    /// written), then the topics a finished study covers.
    Checklist,
    /// Generates the data files every `mapping.json` names from the source's tables, then
    /// checks them cell for cell.
    Data,
    /// Writes the measured moments and the mapped feel files from every `feel-map.json`.
    Feel {
        /// Replace feel files that already exist.
        #[arg(long)]
        overwrite: bool,
    },
    /// A read-only SQL query over the source's tables.db (`select … from "TbItem"`).
    Sql {
        query: String,
        #[arg(long, default_value_t = 40)]
        limit: usize,
        /// The source id (default: the only one with tables).
        #[arg(long)]
        source: Option<String>,
    },
    /// One table: its columns and rows (or every table's name when none is given).
    Table {
        name: Option<String>,
        #[arg(long, default_value_t = 20)]
        limit: usize,
        #[arg(long)]
        source: Option<String>,
    },
    /// Search table names, columns, cells and text for a word.
    Find {
        text: String,
        #[arg(long, default_value_t = 30)]
        limit: usize,
        #[arg(long)]
        source: Option<String>,
    },
    /// Where a value or table name is used: other tables' cells and the game's code.
    Uses {
        value: String,
        #[arg(long, default_value_t = 30)]
        limit: usize,
        #[arg(long)]
        source: Option<String>,
    },
    /// Unity 2D animated characters (sprites on a `Transform` tree, flipbooks, parts switched on and
    /// off, moved by `AnimationClip`s) to Spine 4.0 JSON, atlas and images, one folder per `Animator` in
    /// `--out`, which Daichi's rig and the demo packer read. Use it when a Unity game animates its
    /// characters without Spine; pass the bundles they use together.
    Unity2d {
        /// Bundles or folders of them.
        #[arg(required = true)]
        paths: Vec<PathBuf>,
        /// Where each character's folder goes.
        #[arg(long)]
        out: PathBuf,
        /// The Unity version, when the bundles have it stripped (the app's `globalgamemanagers`
        /// names it, e.g. `6000.3.12f1`).
        #[arg(long)]
        unity: Option<String>,
        /// Only characters whose name holds this word.
        #[arg(long)]
        only: Option<String>,
    },
    /// Unity characters baked into textures (a position texture per character, no skeleton: "GPU
    /// Spine", vertex animation textures) to Spine 4.0 JSON, atlas and images, one folder per prefab
    /// in `--out`, which Daichi's rig and Study's player read. Give the app's bundles and what the
    /// game downloaded; a file holding many bundles back to back is read whole.
    Baked {
        /// Bundles, packs or folders of them.
        #[arg(required = true)]
        paths: Vec<PathBuf>,
        /// Where each character's folder goes.
        #[arg(long)]
        out: PathBuf,
        /// The Unity version, when the bundles have it stripped (the app's `globalgamemanagers`
        /// names it, e.g. `6000.3.12f1`).
        #[arg(long)]
        unity: Option<String>,
        /// Only characters whose name holds this word.
        #[arg(long)]
        only: Option<String>,
    },
    /// Spine 3.8 binary skeletons (`.skel`, `.skel.bytes`) to Spine 3.8 JSON beside each one, which
    /// Daichi's rig and the demo packer read. Use it when a decoded game's Spine files are 3.8
    /// binaries (older Unity games); a folder converts every one in it.
    Spine {
        /// `.skel` files or folders holding them.
        #[arg(required = true)]
        paths: Vec<PathBuf>,
    },
    /// A store-style Android phone on this computer, for games that download their art and data
    /// only after they open (most gacha games). `open` installs an app source on it and opens the
    /// game for the user to sign in and download; `pull` copies what it downloaded into
    /// `.daichi/reference/<source>/device/`.
    Phone {
        #[command(subcommand)]
        action: crate::ref_phone::PhoneAction,
    },
    /// Plays a studied game on a phone (open it first: `ref phone open`) and films it into the
    /// game's clips, a clip per piece. Who plays is Settings · Agent › Play: you (it prints how),
    /// or a model through Midscene (Direct: it waits while that plays, and returns when it needs
    /// you). Again: lets a stuck player carry on, or watches it again.
    Play {
        game: String,
        /// How long it plays (default 60; a player agent's round, 10).
        #[arg(long)]
        minutes: Option<u32>,
        /// The phone or emulator (default: the only one on).
        #[arg(long)]
        device: Option<String>,
        /// What you try next, when you play (Agent): starts a clip, and is its line in the notes.
        #[arg(long)]
        note: Option<String>,
        /// Ends the play: its last clip is cut.
        #[arg(long)]
        stop: bool,
    },
    /// A digest by slug (`sys-gacha`, `feel`, `read-look`), or the list of them.
    Digest {
        slug: Option<String>,
        #[arg(long)]
        source: Option<String>,
    },
    /// What Study shows of a studied game: each section of its page (what it says, the drawings,
    /// what didn't parse and why) and how many of each thing it has. Every game when unset.
    Page {
        /// The game, or any part of it (the app fetched from a store page).
        game: Option<String>,
    },
    /// Find things in a studied game by words in their names, folders, tags or text:
    /// characters, screens, art, clips, sounds, docs, tables, timings.
    Items {
        /// The game, or any part of it.
        game: String,
        /// Words, all of them found.
        words: Vec<String>,
        /// Only one kind: character, screen, art, clip, sound, doc, table, timing.
        #[arg(long)]
        kind: Option<String>,
        #[arg(long, default_value_t = 40)]
        limit: u32,
    },
}

/// The studied game `id` names (it or a part of it), with every source.
fn studied(project: &daichi_project::Project, id: &str) -> Result<(Vec<sources::Source>, String)> {
    let all = sources::list(project);
    let game = study::game_of(&all, id)
        .map(|g| g.id.clone())
        .with_context(|| {
            format!(
                "no game {id} (games: {})",
                study::games(&all)
                    .map(|s| s.id.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })?;
    Ok((all, game))
}

/// A game's page as text: what each section says and draws, and what didn't parse.
fn page_text(cat: &Catalog) -> String {
    let p = &cat.page;
    let mut out = String::new();
    let parts: Vec<&str> = p.parts.iter().map(|x| x.name.as_str()).collect();
    let _ = writeln!(out, "{} ({}) · {}", p.name, p.id, parts.join(" + "));
    let h = &p.head;
    if let Some(now) = &cat.card.now {
        let _ = writeln!(out, "  now: {now}");
    }
    let _ = writeln!(
        out,
        "  top: {} · {} stats · {} verdicts · {} pictures",
        if h.pitch.is_some() {
            "pitch"
        } else {
            "no pitch"
        },
        h.stats.len(),
        h.verdicts.len(),
        p.reel.len()
    );
    for a in &p.areas {
        let mut bits = Vec::new();
        if a.summary.is_some() {
            bits.push("summary".to_owned());
        }
        bits.push(format!("{} facts", a.facts.len()));
        if !a.missing.is_empty() {
            bits.push(format!("{} not found", a.missing.len()));
        }
        if !a.blocks.is_empty() {
            let kinds: Vec<&str> = a.blocks.iter().map(Block::kind).collect();
            bits.push(format!("draws {}", kinds.join(", ")));
        }
        let light = format!("{:?}", a.light).to_lowercase();
        let _ = writeln!(out, "  {} [{light}] {}", a.name, bits.join(" · "));
    }
    let kinds: Vec<&str> = p.cast.blocks.iter().map(Block::kind).collect();
    let _ = writeln!(
        out,
        "  Characters: {}{}",
        if p.cast.summary.is_some() {
            "summary"
        } else {
            "no summary"
        },
        if kinds.is_empty() {
            String::new()
        } else {
            format!(" · draws {}", kinds.join(", "))
        }
    );
    let counts: Vec<String> = p
        .counts
        .iter()
        .map(|c| format!("{} {}", c.count, c.kind.as_str()))
        .collect();
    let _ = writeln!(out, "  has: {}", counts.join(", "));
    for problem in &p.problems {
        let _ = writeln!(out, "  not drawn: {problem}");
    }
    out
}

/// The source folder to query: the named one, else the only one with tables.
fn source_dir(
    project: &daichi_project::Project,
    source: Option<&str>,
) -> Result<(String, PathBuf)> {
    let all = sources::list(project);
    let with_tables: Vec<&sources::Source> = all
        .iter()
        .filter(|s| tables::db_path(&sources::reference_dir(project).join(&s.id)).is_file())
        .collect();
    let pick = match source {
        Some(id) => all.iter().find(|s| s.id == id).with_context(|| {
            format!(
                "no source {id} (sources: {})",
                all.iter()
                    .map(|s| s.id.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })?,
        None => match with_tables.as_slice() {
            [one] => one,
            [] => bail!(
                "no source has tables yet (decode an app or a web game: daichi ref decode <source>)"
            ),
            many => bail!(
                "several sources have tables; pass --source ({})",
                many.iter()
                    .map(|s| s.id.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            ),
        },
    };
    Ok((
        pick.id.clone(),
        sources::reference_dir(project).join(&pick.id),
    ))
}

fn cell(v: &Value) -> String {
    let s = match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    };
    sources::clip(&s, 60)
}

fn print_rows(cols: &[String], rows: &[Vec<Value>], total: Option<u64>) {
    let mut out = String::new();
    let _ = writeln!(out, "{}", cols.join(" | "));
    for r in rows {
        let _ = writeln!(
            out,
            "{}",
            r.iter().map(cell).collect::<Vec<_>>().join(" | ")
        );
    }
    match total {
        Some(t) if t > rows.len() as u64 => {
            let _ = writeln!(out, "({} of {t} rows)", rows.len());
        }
        _ => {
            let _ = writeln!(out, "({} rows)", rows.len());
        }
    }
    print!("{out}");
}

/// Runs a research script that writes one folder per character (`--out`), and gives what it says.
fn character_folders(
    script: &str,
    paths: &[PathBuf],
    out: &std::path::Path,
    unity: Option<String>,
    only: Option<String>,
) -> Result<String> {
    let mut args = vec![
        std::ffi::OsString::from("--out"),
        std::path::absolute(out)?.into(),
    ];
    if let Some(v) = unity {
        args.extend(["--unity".into(), v.into()]);
    }
    if let Some(w) = only {
        args.extend(["--only".into(), w.into()]);
    }
    for p in paths {
        args.push(
            std::path::absolute(p)
                .with_context(|| p.display().to_string())?
                .into(),
        );
    }
    let refs: Vec<&std::path::Path> = args.iter().map(std::path::Path::new).collect();
    daichi_intake::app::python::run(script, &refs, std::time::Duration::from_secs(3600))
        .map_err(anyhow::Error::msg)
}

#[allow(clippy::too_many_lines)]
pub fn cmd_ref(args: &ProjectArgs, command: RefCommand) -> Result<()> {
    let project = open_project(args)?;
    match command {
        RefCommand::Status { source } => {
            let all = sources::list(&project);
            let picked: Vec<&sources::Source> =
                match source.as_deref() {
                    Some(id) => vec![all.iter().find(|s| s.id == id).with_context(|| {
                        format!("no source {id} (daichi ref status lists them)")
                    })?],
                    None => all.iter().collect(),
                };
            let mut out = String::new();
            for s in picked {
                status_of(&project, s, &mut out);
            }
            if out.is_empty() {
                out.push_str("no sources yet\n");
            }
            print!("{out}");
        }
        RefCommand::Fetch {
            target,
            via,
            platform,
            version,
            again,
            decode,
            ways,
            check,
        } => {
            // The user's store accounts, from the keychain (never printed).
            daichi_intake::fetch::set_accounts(Box::new(daichi_core::keys::Keys::new(
                &crate::daemon_client::data_dir(),
            )));
            let cx = fetch::Ctx::system();
            if ways || check {
                let list = if check {
                    fetch::check(&cx)
                } else {
                    fetch::ways(&cx)
                };
                if args.json {
                    return print_json(&list);
                }
                print!("{}", ways_text(&list));
                return Ok(());
            }
            let platform = match platform.as_deref() {
                Some(p) => Some(
                    fetch::Platform::parse(p)
                        .with_context(|| format!("--platform is android or ios, not {p}"))?,
                ),
                None => None,
            };
            let req = fetch::Request {
                via,
                platform,
                version,
                again,
                decode,
            };
            let target = target.unwrap_or_default();
            let report = fetch::fetch(&project, &target, &req, &cx)?;
            if args.json {
                return print_json(&report);
            }
            print!("{}", fetch_text(&report));
        }
        RefCommand::Phone { action } => crate::ref_phone::cmd_phone(&project, action)?,
        RefCommand::Play {
            game,
            minutes,
            device,
            note,
            stop,
        } => crate::ref_play::cmd_play(
            &project,
            crate::ref_play::PlayArgs {
                game,
                minutes,
                device,
                note,
                stop,
            },
        )?,
        RefCommand::Spine { paths } => {
            let paths = paths
                .iter()
                .map(|p| std::path::absolute(p).with_context(|| p.display().to_string()))
                .collect::<Result<Vec<_>>>()?;
            let refs: Vec<&std::path::Path> = paths.iter().map(PathBuf::as_path).collect();
            let out = daichi_intake::app::python::run(
                "spine38_json.py",
                &refs,
                std::time::Duration::from_secs(3600),
            )
            .map_err(anyhow::Error::msg)?;
            print!("{out}");
        }
        RefCommand::Unity2d {
            paths,
            out,
            unity,
            only,
        } => print!(
            "{}",
            character_folders("unity2d_spine.py", &paths, &out, unity, only)?
        ),
        RefCommand::Baked {
            paths,
            out,
            unity,
            only,
        } => print!(
            "{}",
            character_folders("unity_baked_spine.py", &paths, &out, unity, only)?
        ),
        RefCommand::Checklist => {
            print!("{}", daichi_intake::jobs::checklist_text(&project));
        }
        RefCommand::Data => {
            if daichi_intake::datalock::mappings(&project).is_empty() {
                bail!("no mapping yet: write .daichi/reference/<source>/mapping.json first");
            }
            let (written, mut problems) = daichi_intake::datalock::apply(&project, None);
            problems.extend(daichi_intake::datalock::verify(&project));
            print_written(&written, &problems);
        }
        RefCommand::Feel { overwrite } => {
            let (written, problems) = daichi_intake::feelref::apply(&project, overwrite);
            if written.is_empty() && problems.is_empty() {
                bail!("no feel map yet: write .daichi/reference/<source>/feel-map.json first");
            }
            print_written(&written, &problems);
        }
        RefCommand::Decode { source, wiki_pages } => {
            if !sources::list(&project).iter().any(|s| s.id == source) {
                bail!(
                    "no source {source} (sources: {})",
                    sources::list(&project)
                        .iter()
                        .map(|s| s.id.as_str())
                        .collect::<Vec<_>>()
                        .join(", ")
                );
            }
            let s = sources::decode(&project, &source, sources::Decode { wiki_pages })?;
            if args.json {
                return print_json(&s);
            }
            print_decoded(&project, &s);
        }
        RefCommand::Sql {
            query,
            limit,
            source,
        } => {
            let (_, dir) = source_dir(&project, source.as_deref())?;
            let conn = tables::open(&dir).map_err(anyhow::Error::msg)?;
            let (cols, rows) = tables::query(&conn, &query, limit).map_err(anyhow::Error::msg)?;
            if args.json {
                return print_json(&serde_json::json!({ "columns": cols, "rows": rows }));
            }
            print_rows(&cols, &rows, None);
        }
        RefCommand::Table {
            name,
            limit,
            source,
        } => {
            let (_, dir) = source_dir(&project, source.as_deref())?;
            let conn = tables::open(&dir).map_err(anyhow::Error::msg)?;
            let infos = tables::tables(&conn);
            let Some(name) = name else {
                if args.json {
                    return print_json(&infos);
                }
                for t in &infos {
                    println!(
                        "{:<40} {:>7} rows  {:<9} {}",
                        t.name,
                        t.rows,
                        t.kind,
                        sources::clip(&t.columns.join(","), 70)
                    );
                }
                return Ok(());
            };
            let real = tables::resolve_table(&conn, &name)
                .with_context(|| format!("no table {name} (try: daichi ref find {name})"))?;
            let total = infos.iter().find(|t| t.name == real).map(|t| t.rows);
            let (cols, rows) = tables::sample(&conn, &real, limit).map_err(anyhow::Error::msg)?;
            if args.json {
                return print_json(
                    &serde_json::json!({ "table": real, "columns": cols, "rows": rows }),
                );
            }
            println!("{real}");
            print_rows(&cols, &rows, total);
        }
        RefCommand::Find {
            text,
            limit,
            source,
        } => {
            let (_, dir) = source_dir(&project, source.as_deref())?;
            let conn = tables::open(&dir).map_err(anyhow::Error::msg)?;
            let hits = tables::find(&conn, &text, limit);
            if args.json {
                return print_json(&hits);
            }
            if hits.is_empty() {
                println!("nothing matches {text:?}");
            }
            for h in hits {
                println!("{h}");
            }
        }
        RefCommand::Uses {
            value,
            limit,
            source,
        } => {
            let (_, dir) = source_dir(&project, source.as_deref())?;
            let conn = tables::open(&dir).map_err(anyhow::Error::msg)?;
            let mut hits = Vec::new();
            // Cells equal to the value (ids used by other tables).
            for t in tables::tables(&conn) {
                for c in &t.columns {
                    let sql = format!(
                        "SELECT COUNT(*) FROM \"{}\" WHERE CAST(\"{}\" AS TEXT) = ?1",
                        t.name.replace('"', "\"\""),
                        c.replace('"', "\"\"")
                    );
                    let n: i64 = conn.query_row(&sql, [&value], |r| r.get(0)).unwrap_or(0);
                    if n > 0 {
                        hits.push(format!("{}.{c}: {n} rows", t.name));
                    }
                }
                if hits.len() >= limit {
                    break;
                }
            }
            // The game's code that names it.
            let code = dir.join("raw/code");
            for f in daichi_intake::stamp::walk(&code) {
                if hits.len() >= limit {
                    break;
                }
                let Ok(text) = std::fs::read_to_string(&f) else {
                    continue;
                };
                if let Some(at) = text.find(&value) {
                    let line = text[..at].matches('\n').count() + 1;
                    let rel = f.strip_prefix(&dir).unwrap_or(&f).display().to_string();
                    let start = text[..at].rfind('\n').map_or(0, |i| i + 1);
                    let end = text[at..].find('\n').map_or(text.len(), |i| at + i);
                    hits.push(format!(
                        "{rel}:{line}  {}",
                        sources::clip(text[start..end].trim(), 100)
                    ));
                }
            }
            if args.json {
                return print_json(&hits);
            }
            if hits.is_empty() {
                println!("nothing uses {value:?}");
            }
            for h in hits {
                println!("{h}");
            }
        }
        RefCommand::Page { game } => {
            let all = sources::list(&project);
            let ids: Vec<String> = match game {
                Some(id) => vec![studied(&project, &id)?.1],
                None => study::games(&all).map(|g| g.id.clone()).collect(),
            };
            if ids.is_empty() {
                println!("no studied games yet");
            }
            for id in ids {
                let game = all.iter().find(|s| s.id == id).context("game gone")?;
                let cat = Catalog::build(&project, &all, game);
                if args.json {
                    print_json(&cat.page)?;
                } else {
                    print!("{}", page_text(&cat));
                }
            }
        }
        RefCommand::Items {
            game,
            words,
            kind,
            limit,
        } => {
            let (all, id) = studied(&project, &game)?;
            let game = all.iter().find(|s| s.id == id).context("game gone")?;
            let kind = match kind.as_deref() {
                Some(k) => Some(ItemKind::parse(k).with_context(|| {
                    format!("no kind {k} (character, screen, art, clip, sound, doc, table, timing)")
                })?),
                None => None,
            };
            let found = Catalog::build(&project, &all, game).query(&ItemQuery {
                kind,
                q: Some(words.join(" ")),
                limit: Some(limit),
                ..ItemQuery::default()
            });
            if args.json {
                return print_json(&found);
            }
            for i in &found.items {
                let place = i.path.as_deref().unwrap_or(&i.id);
                let sub = i
                    .sub
                    .as_deref()
                    .map(|s| format!("  {s}"))
                    .unwrap_or_default();
                println!("{:<9} {}  {place}{sub}", i.kind.as_str(), i.title);
            }
            let kinds: Vec<String> = found
                .kinds
                .iter()
                .map(|c| format!("{} {}", c.count, c.kind.as_str()))
                .collect();
            println!(
                "({} of {} · {})",
                found.items.len(),
                found.total,
                kinds.join(", ")
            );
        }
        RefCommand::Digest { slug, source } => {
            let all = sources::list(&project);
            let picked: Vec<&sources::Source> = all
                .iter()
                .filter(|s| source.as_deref().is_none_or(|id| s.id == id))
                .collect();
            match slug {
                None => {
                    for s in picked {
                        for d in &s.digests {
                            println!(
                                "{:<28} {:<24} {:>5} tok  {}",
                                d.slug, s.id, d.tokens, d.heading
                            );
                        }
                    }
                }
                Some(slug) => {
                    let d = picked
                        .iter()
                        .find_map(|s| s.digests.iter().find(|d| d.slug == slug))
                        .with_context(|| {
                            format!("no digest {slug} (list them: daichi ref digest)")
                        })?;
                    let path = project.resolve(&d.file)?;
                    print!("{}", std::fs::read_to_string(path)?);
                }
            }
        }
    }
    Ok(())
}

/// One line per try, after the game and its ids (agents read it).
fn fetch_text(r: &fetch::FetchReport) -> String {
    let mut out = String::new();
    let name = r.app.name.as_deref().unwrap_or(&r.source);
    let ids = r.app.ids_line();
    if ids.is_empty() && r.tries.is_empty() {
        let _ = writeln!(
            out,
            "{name}  no Play or App Store app found from this link; ask the user for the store link or the file"
        );
        return out;
    }
    let store = !ids.is_empty();
    let _ = writeln!(out, "{name}  {}", if store { &ids } else { "no store app" });
    for t in &r.tries {
        let outcome = format!("{:?}", t.outcome).to_lowercase();
        let detail = if t.outcome == fetch::Outcome::Ok {
            format!("ok  {}", t.detail)
        } else {
            format!("{outcome}: {}", t.detail)
        };
        let _ = writeln!(out, "{:<8} {:<13} {detail}", t.platform.as_str(), t.way);
    }
    for id in &r.made {
        let _ = writeln!(out, "decode it: daichi ref decode {id}");
    }
    let got = r
        .tries
        .iter()
        .any(|t| t.outcome == fetch::Outcome::Ok || t.source.is_some());
    if !store && !got {
        let _ = writeln!(out, "ask the user for the store link or the file");
    }
    if r.tries.iter().any(|t| t.outcome == fetch::Outcome::Ask)
        && !r.tries.iter().any(|t| t.outcome == fetch::Outcome::Ok)
    {
        let _ = writeln!(
            out,
            "nothing fetched without the user: tell them what an `ask` line needs"
        );
    }
    out
}

/// `--ways` / `--check`: each way, its tools, its need and its health.
fn ways_text(ways: &[fetch::WayInfo]) -> String {
    let now = daichi_engine::sessions::now();
    let ago = |t: f64| {
        let mins = ((now - t) / 60_000.0).max(0.0);
        if mins < 90.0 {
            format!("{mins:.0} min ago")
        } else if mins < 48.0 * 60.0 {
            format!("{:.0} h ago", mins / 60.0)
        } else {
            format!("{:.0} days ago", mins / 1440.0)
        }
    };
    let mut out = String::new();
    for w in ways {
        let platform = w.platform.map_or("any", fetch::Platform::as_str);
        let tools = if w.tools.is_empty() {
            "no tool".to_owned()
        } else {
            w.tools
                .iter()
                .map(|t| format!("{} {}", t.id, if t.installed { "ok" } else { "missing" }))
                .collect::<Vec<_>>()
                .join(", ")
        };
        let need = w.ask.as_deref().map_or_else(
            || format!("needs {} (met)", w.need),
            |a| format!("ask: {a}"),
        );
        let health = match (&w.health.error, w.health.ok, w.health.failed) {
            (Some(e), _, Some(at)) => format!("failed {}: {e}", ago(at)),
            (None, Some(at), _) => format!("ok {}", ago(at)),
            _ => "not run yet".to_owned(),
        };
        let _ = writeln!(
            out,
            "{:<13} {platform:<8} {tools:<22} {need}  · {health}",
            w.id
        );
        if let Some(saw) = &w.checked {
            let _ = writeln!(out, "{:<13} check: {saw}", "");
        }
    }
    out
}

/// What a decode made, in a few lines: its steps, then where to read it.
fn print_decoded(project: &daichi_project::Project, s: &sources::Source) {
    let mut out = String::new();
    for st in &s.steps {
        let status = format!("{:?}", st.status).to_lowercase();
        let _ = writeln!(
            out,
            "{status:<8} {}{}",
            st.name,
            st.detail
                .as_deref()
                .map(|d| format!(": {d}"))
                .unwrap_or_default()
        );
        if !st.needs.is_empty() {
            let _ = writeln!(
                out,
                "         needs {} (daichi doctor)",
                st.needs.join(", ")
            );
        }
    }
    if let Some(engine) = &s.engine {
        let _ = writeln!(out, "engine   {engine}");
    }
    let dir = format!(".daichi/reference/{}", s.id);
    if !s.digests.is_empty() {
        let tokens: u32 = s.digests.iter().map(|d| d.tokens).sum();
        let _ = writeln!(
            out,
            "{} sections, ~{tokens} tokens, in {dir}/digests/ (daichi ref digest --source {}; cite {}#<slug>)",
            s.digests.len(),
            s.id,
            s.cite()
        );
        warn_big(&mut out, "", tokens);
    }
    if tables::db_path(&sources::reference_dir(project).join(&s.id)).is_file() {
        let _ = writeln!(out, "tables: daichi ref table --source {}", s.id);
    }
    if !s.media.is_empty() {
        let _ = writeln!(out, "{} images: {}", s.media.len(), s.media.join(", "));
    }
    if !s.made.is_empty() {
        let _ = writeln!(
            out,
            "made sources: {} (decode them too if you need them)",
            s.made.join(", ")
        );
    }
    print!("{out}");
}

/// More than this is too much to read whole in one context: a warning, never a limit.
const BIG_TOKENS: u32 = 150_000;

fn warn_big(out: &mut String, indent: &str, tokens: u32) {
    if tokens > BIG_TOKENS {
        let _ = writeln!(
            out,
            "{indent}warning: ~{tokens} tokens is more than one context holds; search it and read the parts you need (or split it across subagents)"
        );
    }
}

/// What `daichi ref data` and `daichi ref feel` wrote, and what is wrong.
fn print_written(written: &[String], problems: &[String]) {
    for f in written {
        println!("wrote {f}");
    }
    for p in problems {
        println!("problem: {p}");
    }
    if problems.is_empty() {
        println!("ok");
    }
}

/// One source's block for `daichi ref status`.
fn status_of(project: &daichi_project::Project, s: &sources::Source, out: &mut String) {
    let kind = format!("{:?}", s.kind).to_lowercase();
    let at = s
        .path
        .clone()
        .or_else(|| s.files.first().cloned())
        .unwrap_or_else(|| s.origin.clone());
    let _ = writeln!(out, "{}  {kind}  {at}", s.id);
    if let Some(size) = sources::disk_size(project, s) {
        let _ = writeln!(
            out,
            "  {} files · {} · {} docs (.md/.txt) ~{} tokens",
            size.files,
            sources::human_bytes(size.bytes),
            size.docs,
            size.doc_tokens
        );
        if !s.decoded() {
            warn_big(out, "  ", size.doc_tokens);
        }
    } else if s.path.is_some() {
        let _ = writeln!(out, "  warning: not on disk any more");
    }
    if s.decoded() {
        let tokens: u32 = s.digests.iter().map(|d| d.tokens).sum();
        let tables = tables::open(&sources::reference_dir(project).join(&s.id))
            .map_or(0, |c| tables::tables(&c).len());
        let _ = writeln!(
            out,
            "  decoded: {} sections ~{tokens} tokens · {tables} tables · {} images{}",
            s.digests.len(),
            s.media.len(),
            s.engine
                .as_deref()
                .map(|e| format!(" · {e}"))
                .unwrap_or_default()
        );
        warn_big(out, "  ", tokens);
        for st in s
            .steps
            .iter()
            .filter(|st| st.status != sources::SourceStepStatus::Ok)
        {
            let _ = writeln!(
                out,
                "  {}: {:?}{}",
                st.name,
                st.status,
                st.detail
                    .as_deref()
                    .map(|d| format!(" ({d})"))
                    .unwrap_or_default()
            );
        }
    } else if !matches!(s.kind, sources::SourceKind::Idea) {
        let _ = writeln!(out, "  not decoded (daichi ref decode {})", s.id);
    }
}

/// `daichi doctor [--install [tool]]`: which intake tools are here; `--install` makes the research
/// venv (`unitypy`), or installs the tool it names.
pub fn cmd_doctor(install: Option<&str>) -> Result<()> {
    use daichi_intake::tools;
    if let Some(id) = install {
        if tools::spec(id).is_none() {
            bail!(
                "no tool {id} (tools: {})",
                tools::TOOLS
                    .iter()
                    .map(|t| t.id)
                    .collect::<Vec<_>>()
                    .join(", ")
            );
        }
        let _ = tools::begin(id);
        match tools::install(id) {
            Ok(path) => println!("installed {id}: {}", path.display()),
            Err(e) => bail!("could not install {id}: {e}"),
        }
    }
    for spec in tools::TOOLS {
        if tools::locate(spec.id).is_some() {
            println!("ok       {:<16} {}", spec.id, spec.purpose);
        } else {
            let plan = tools::plan(spec);
            println!(
                "missing  {:<16} {} (about {} MB)\n         install: {}",
                spec.id, spec.purpose, plan.size_mb, plan.command
            );
        }
    }
    Ok(())
}
