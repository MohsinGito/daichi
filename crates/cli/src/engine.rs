//! `daichi engine`: the engine this game has, the others it can have, and giving it one of them.

use std::fmt::Write as _;
use std::path::PathBuf;

use anyhow::Result;
use clap::Subcommand;
use daichi_engine::engine_pack;
use daichi_project::EnginePack;

use crate::agent::{ProjectArgs, open_project, print_json};
use crate::daemon_client::data_dir;

#[derive(Debug, Subcommand)]
pub enum EngineCommand {
    /// Give this game another engine: a name (one of Daichi's, or any other), or a folder (an
    /// engine's, or a game's that has one). What it had is kept for `back`.
    Use {
        #[arg(value_name = "NAME OR FOLDER")]
        engine: String,
    },
    /// Go back to the engine it had before. Again: this one.
    Back,
}

pub fn cmd_engine(args: &ProjectArgs, command: Option<EngineCommand>) -> Result<bool> {
    let mut project = open_project(args)?;
    match command {
        Some(EngineCommand::Use { engine }) => engine_pack::change(&mut project, &engine)?,
        Some(EngineCommand::Back) => engine_pack::back(&mut project)?,
        None => {}
    }
    let games: Vec<PathBuf> = daichi_core::daemon::recent_projects(&data_dir())
        .into_iter()
        .map(|game| game.path.into())
        .collect();
    let list = engine_pack::list(project.root(), &games);
    if args.json {
        print_json(&list)?;
        return Ok(true);
    }
    print!("{}", about(&list.engine, list.version.as_deref()));
    if let Some(before) = &list.before {
        println!("  before: {} (`daichi engine back`)", before.label);
    }
    println!("\n`daichi engine use <name or folder>`:");
    for choice in &list.choices {
        let dimensions = choice.dimensions.join(" and ").to_uppercase();
        let from = choice.from.as_ref();
        println!(
            "  {}  {} {dimensions}{}{}",
            choice.pick,
            choice.label,
            from.map_or_else(String::new, |game| format!(", from {game}")),
            if choice.joins {
                ""
            } else {
                ", its games don't run in Daichi yet"
            },
        );
    }
    Ok(true)
}

/// Which engine it is, whose Daichi's knowledge of it is, and what the app offers with it.
pub fn about(engine: &EnginePack, version: Option<&str>) -> String {
    let mut out = String::new();
    if engine.id.is_empty() {
        out.push_str(
            "no engine yet: Daichi sees it when its package or its files are here, or say it (`daichi engine use`)\n",
        );
        return out;
    }
    let whose = if engine.problem.is_some() {
        "the game's own, .daichi/engine/, can't be read".to_owned()
    } else if engine.is_own() {
        let from = engine.from.as_ref();
        format!(
            "the game's own, .daichi/engine/{}",
            from.map_or_else(String::new, |game| format!(", from {game}"))
        )
    } else if engine.known {
        "Daichi knows it".to_owned()
    } else {
        "nobody has told Daichi about it: the skill daichi-bring-engine".to_owned()
    };
    let version = version.map_or_else(String::new, |version| format!(" {version}"));
    let _ = writeln!(out, "engine {}{version} ({whose})", engine.label);
    if let Some(problem) = &engine.problem {
        let _ = writeln!(out, "  {problem}");
    } else if !engine.can.is_empty() {
        let _ = writeln!(out, "  the app offers: {}", engine.can.join(", "));
    } else if engine.is_own() {
        out.push_str("  the app offers nothing yet: \"can\" in engine.json says what works\n");
    } else if engine.known {
        out.push_str(
            "  its games don't run in Daichi yet: the skill daichi-engine says what does work\n",
        );
    }
    out
}
