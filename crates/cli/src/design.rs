//! `mosim design page`: the game's page in Design as Mosim draws it, stop by stop (plan
//! `docs/plans/design.md`). A way to see the work, not a check of it.

use std::fmt::Write as _;

use anyhow::Result;
use clap::Subcommand;
use mosim_engine::blocks::Block;
use mosim_engine::design::journey::{self, Journey, LookMark, PlayRef, Stop, ThingState};

use crate::agent::{ProjectArgs, open_index, open_project, print_json};

#[derive(Debug, Subcommand)]
pub enum DesignCommand {
    /// What the page draws from `.mosim/design/page/`: each stop's things and their states, its
    /// checks with the user's marks and words, the Scenarios no stop names, what didn't parse.
    Page,
}

/// ` · play last-night`, saying so when the game has no Scenario of that id.
fn play(p: Option<&PlayRef>) -> String {
    match p {
        Some(p) if p.found => format!(" · play {}", p.id),
        Some(p) => format!(" · play {} (no Scenario has this id)", p.id),
        None => String::new(),
    }
}

/// One stop: its line, its things with their states, its checks with the user's marks.
fn stop_text(out: &mut String, n: usize, s: &Stop) {
    let _ = writeln!(
        out,
        "\n{} · {} ({}){}{}",
        n,
        s.title,
        s.id,
        s.when
            .as_ref()
            .map(|w| format!(" · {w}"))
            .unwrap_or_default(),
        play(s.play.as_ref())
    );
    let _ = writeln!(
        out,
        "  {} of {} built · {} numbers · {} screens in order · drawings: {}",
        s.built,
        s.things.len(),
        s.numbers.len(),
        s.beats.len(),
        if s.blocks.is_empty() {
            "none".to_owned()
        } else {
            s.blocks
                .iter()
                .map(Block::kind)
                .collect::<Vec<_>>()
                .join(", ")
        }
    );
    for t in &s.things {
        let word = match t.state {
            ThingState::Built => "built",
            ThingState::Building => "building",
            ThingState::Designed => "designed",
        };
        let doc = match &t.doc {
            Some(d) if d.title.is_some() => format!(" · doc {}", d.id),
            Some(d) => format!(" · doc {} (no doc has this id)", d.id),
            None => String::new(),
        };
        let _ = writeln!(
            out,
            "  - [{word}] {}{}{doc}{}",
            t.label,
            play(t.play.as_ref()),
            if t.new { " · new" } else { "" }
        );
    }
    for c in &s.checks {
        let mark = match &c.mark {
            None => "waiting".to_owned(),
            Some(m) if m.mark == LookMark::Ok => "looks right".to_owned(),
            Some(m) => match &m.words {
                Some(w) => format!("something's off: \"{w}\""),
                None => "something's off".to_owned(),
            },
        };
        let _ = writeln!(
            out,
            "  ? {} · {}{} → {mark}",
            c.key,
            c.ask,
            play(c.play.as_ref())
        );
    }
}

/// The page as text.
fn page_text(j: &Journey) -> String {
    let mut out = String::new();
    let Some(head) = &j.head else {
        out.push_str("no page yet: write `.mosim/design/page/game.json` and one file per stop\n");
        for p in &j.problems {
            let _ = writeln!(out, "  ! {p}");
        }
        return out;
    };
    let _ = writeln!(out, "{}", head.name);
    if let Some(line) = &head.line {
        let _ = writeln!(out, "  {line}");
    }
    let stats: Vec<String> = head
        .stats
        .iter()
        .map(|s| format!("{} {}", s.value, s.label))
        .collect();
    let _ = writeln!(
        out,
        "  {}{} of {} things built · {} of {} checks waiting for the user",
        if stats.is_empty() {
            String::new()
        } else {
            format!("{} · ", stats.join(" · "))
        },
        j.counts.built,
        j.counts.things,
        j.counts.waiting,
        j.counts.checks
    );
    for (i, s) in j.stops.iter().enumerate() {
        if j.band.is_some_and(|b| b as usize == i) {
            out.push_str("\n---- the game stops here today ----\n");
        }
        stop_text(&mut out, i + 1, s);
    }
    if !j.ten.is_empty() {
        let _ = writeln!(out, "\nto play first: {}", j.ten.join(", "));
    }
    if !j.loose.is_empty() {
        let _ = writeln!(
            out,
            "\n{} Scenarios no stop names: {}",
            j.loose.len(),
            j.loose.join(", ")
        );
    }
    if !j.problems.is_empty() {
        out.push_str("\nnot drawn (didn't parse):\n");
        for p in &j.problems {
            let _ = writeln!(out, "  ! {p}");
        }
    }
    out
}

pub fn cmd_design(args: &ProjectArgs, command: &DesignCommand) -> Result<bool> {
    let project = open_project(args)?;
    let index = open_index(&project)?;
    match command {
        DesignCommand::Page => {
            let page = journey::read(&project, &index)?;
            if args.json {
                print_json(&page)?;
            } else {
                print!("{}", page_text(&page));
            }
        }
    }
    Ok(true)
}
