//! `daichi content add|update|list`: the content loader the game owns with the parts it uses, and
//! the game's content files (`<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`…).

use std::fmt::Write as _;

use anyhow::Result;
use clap::Subcommand;
use daichi_engine::loader::{self, Report};

use crate::agent::{ProjectArgs, open_index, open_project, print_json};

#[derive(Debug, Subcommand)]
pub enum ContentCommand {
    /// Copy the content loader into the game (the game owns it from then on), or a part it needs.
    #[command(after_help = parts_help())]
    Add {
        /// Parts to bring along: `economy`, `sound`…
        parts: Vec<String>,
        /// Where the loader's first copy goes, from the game's root (default: `src/content-loader` in
        /// the folder of its page).
        #[arg(long)]
        dir: Option<String>,
    },
    /// Bring the game's loader up to this Daichi's. Files the game changed are left alone.
    Update {
        /// Replace the files the game changed too (`git diff` then shows what that did).
        #[arg(long)]
        force: bool,
    },
    /// The game's content files, with where each is used.
    List,
    /// Move a one-file kit (`theme.json`) into a kit folder: `colors.json`, `texts.json`,
    /// `fonts.json`, `sizes.json`, `slices/<folder>/`.
    SplitKit,
}

fn parts_help() -> String {
    let mut out = "Parts, each imported on its own (`content-loader/economy`):".to_owned();
    let mut last = "";
    for p in loader::PARTS
        .iter()
        .filter(|p| std::mem::replace(&mut last, p.id) != p.id)
    {
        let _ = write!(out, "\n  {:<11} {}", p.id, p.what);
    }
    out
}

fn print(report: &Report, verb: &str) {
    println!("{} · {} · {verb}", report.dir, report.engine);
    for f in &report.written {
        println!("  wrote    {f}");
    }
    for f in &report.removed {
        println!("  removed  {f}");
    }
    for f in &report.kept {
        println!("  kept     {f}  (the game changed it; --force takes Daichi's)");
    }
    for f in &report.needed {
        println!("  kept     {f}  (no longer Daichi's, but a file the game changed imports it)");
    }
    if report.written.is_empty() && report.removed.is_empty() && report.kept.is_empty() {
        println!("  already current");
    }
}

pub fn cmd_content(args: &ProjectArgs, command: ContentCommand) -> Result<bool> {
    let project = open_project(args)?;
    match command {
        ContentCommand::Add { parts, dir } => {
            let report = loader::add(&project, &parts, dir.as_deref())?;
            if args.json {
                print_json(&report)?;
            } else {
                print(&report, "added");
                let content = loader::is_for(project.engine());
                if content {
                    println!(
                        "the game imports it: import {{ content }} from \"<path to>/{}\"",
                        report.dir
                    );
                }
                let says = if content {
                    "and the part"
                } else {
                    "the game imports it"
                };
                for part in &parts {
                    println!(
                        "{says}: import {{ {part} }} from \"<path to>/{}/{part}\"",
                        report.dir
                    );
                }
                if content {
                    println!(
                        "the `daichi-content` skill says what the files are and how code uses them"
                    );
                }
            }
            Ok(true)
        }
        ContentCommand::Update { force } => {
            let report = loader::update(&project, force)?;
            if args.json {
                print_json(&report)?;
            } else {
                print(&report, "updated");
            }
            Ok(true)
        }
        ContentCommand::SplitKit => {
            let report = daichi_engine::kit::split(&project)?;
            if args.json {
                return print_json(&report).map(|()| true);
            }
            println!("kit folder: {}", report.folder);
            for f in &report.written {
                println!("  wrote    {f}");
            }
            for f in &report.removed {
                println!("  removed  {f}");
            }
            Ok(true)
        }
        ContentCommand::List => {
            let index = open_index(&project)?;
            let items: Vec<_> = index
                .items(&["ui", "actor", "scene", "moment"])?
                .into_iter()
                .filter(|i| daichi_project::content::classify(&i.item.path).is_some())
                .collect();
            if args.json {
                return print_json(&items).map(|()| true);
            }
            if items.is_empty() {
                println!("no content files yet (the `daichi-content` skill has the formats)");
            }
            for i in &items {
                let kind = match i.item.kind.as_str() {
                    "ui" => "screen",
                    "moment" => "feel",
                    other => other,
                };
                println!(
                    "{kind:<7} {:<20} {}  used {}×",
                    i.item.id, i.item.path, i.uses
                );
            }
            Ok(true)
        }
    }
}
