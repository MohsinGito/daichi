//! `daichi ref play` (plan `study-play`): plays a studied game on a phone and films it into the
//! game's Study folder, a clip per piece. Who plays is Settings · Agent › Player: the agent itself
//! (it looks and taps with `daichi device`), another agent in rounds of 10 minutes (this
//! waits while the round plays and reports when it ends), or Midscene with a model (Direct: this
//! waits while it plays, and returns when it needs the agent).

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use anyhow::{Result, anyhow, bail};
use daichi_build::devices::{self, DeviceKind, DeviceState};
use daichi_intake::play::{self, PlayStage, PlayState};
use daichi_intake::{sources, study};
use daichi_project::Project;
use serde_json::json;

use crate::daemon_client;

/// How long it watches a Direct play before it says to watch again.
const WAIT: Duration = Duration::from_secs(8 * 60);

pub struct PlayArgs {
    pub game: String,
    pub minutes: Option<u32>,
    pub device: Option<String>,
    pub note: Option<String>,
    pub stop: bool,
}

fn game_dir(project: &Project, game: &str) -> Result<PathBuf> {
    let all = sources::list(project);
    let found = study::game_of(&all, game).ok_or_else(|| anyhow!("no game {game}"))?;
    Ok(sources::reference_dir(project).join(&found.id))
}

/// The one phone or emulator that is on, when `--device` doesn't say.
fn the_phone() -> Result<String> {
    let on: Vec<_> = devices::all()
        .into_iter()
        .filter(|d| {
            d.state == DeviceState::Online
                && matches!(
                    d.kind,
                    DeviceKind::Usb | DeviceKind::Wifi | DeviceKind::Emulator
                )
        })
        .collect();
    match on.as_slice() {
        [one] => Ok(one.id.clone()),
        [] => bail!("no phone or emulator is on: start one (`daichi device list`)"),
        many => bail!(
            "which device? --device {}",
            many.iter()
                .map(|d| d.id.as_str())
                .collect::<Vec<_>>()
                .join(" | ")
        ),
    }
}

fn state_of(value: serde_json::Value) -> Result<Option<PlayState>> {
    Ok(serde_json::from_value(value)?)
}

fn notes(dir: &Path) -> Vec<String> {
    std::fs::read_to_string(play::dir(dir).join("notes.md"))
        .unwrap_or_default()
        .lines()
        .filter(|l| !l.trim().is_empty())
        .map(str::to_owned)
        .collect()
}

fn summary(dir: &Path, s: &PlayState) -> String {
    let minutes = |secs: u64| secs.div_ceil(60);
    format!(
        "{} pieces in {} (media/clips/play-NN.mp4); player {} min, agent {} min",
        s.pieces,
        dir.join("media/clips").display(),
        minutes(s.player_seconds),
        minutes(s.agent_seconds),
    )
}

pub fn cmd_play(project: &Project, args: PlayArgs) -> Result<()> {
    let id = daemon_client::open_project(project.root())?;
    let dir = game_dir(project, &args.game)?;
    let game = json!({ "project": id, "game": args.game });
    if args.stop {
        match state_of(daemon_client::call("play.stop", &game)?)? {
            Some(s) => println!("stopped: {}", summary(&dir, &s)),
            None => println!("{} hasn't been played", args.game),
        }
        return Ok(());
    }
    if let Some(text) = args.note {
        let s = state_of(daemon_client::call(
            "play.note",
            &json!({ "project": id, "game": args.game, "text": text }),
        )?)?
        .ok_or_else(|| anyhow!("no play running"))?;
        println!("piece {:02}", s.pieces.max(1));
        return Ok(());
    }
    let device = match args.device {
        Some(d) => crate::device::resolve(&d)?.id,
        None => the_phone()?,
    };
    let seen = notes(&dir).len();
    let mut params = json!({ "project": id, "game": args.game, "device": device });
    if let Some(m) = args.minutes {
        params["minutes"] = json!(m);
    }
    if let Ok(by) = std::env::var("DAICHI_SESSION") {
        params["by"] = json!(by);
    }
    let s = state_of(daemon_client::call("play.start", &params)?)?
        .ok_or_else(|| anyhow!("the play didn't start"))?;
    let folder = play::dir(&dir);
    if let Some(session) = &s.player_session {
        println!(
            "The player agent plays a round of {} min on {} (session {session}); Daichi films it and \
             the round ends with it. Watching its notes:",
            s.minutes, s.device
        );
        return watch(&id, &args.game, &dir, seen);
    }
    if s.way == daichi_engine::settings::PlayWay::Agent {
        println!(
            "Filming {} for {} min (until you stop). You play: look with `daichi device shot {device}`, act \
             with `daichi device tap {device} X Y` (swipe, type). Before each new thing you try: \
             `daichi ref play {} --note \"what you try\"`: each note starts a clip and is a line in {}. \
             Done: `daichi ref play {} --stop`. If you can start helper agents (subagents), let one \
             play in rounds of about 10 minutes, keeping {} (how to play this game, for the next \
             round), and coach it through that notebook, so your own conversation stays light.",
            s.device,
            s.minutes,
            args.game,
            folder.join("notes.md").display(),
            args.game,
            play::notebook(&dir).display(),
        );
        return Ok(());
    }
    watch(&id, &args.game, &dir, seen)
}

/// Follows a Direct play: its notes as they come, until it needs the agent, ends, or `WAIT`.
fn watch(id: &str, game: &str, dir: &Path, mut seen: usize) -> Result<()> {
    let until = Instant::now() + WAIT;
    let folder = play::dir(dir);
    loop {
        let lines = notes(dir);
        for line in lines.iter().skip(seen) {
            println!("{line}");
        }
        seen = lines.len();
        let s = state_of(daemon_client::call(
            "play.state",
            &json!({ "project": id, "game": game }),
        )?)?
        .ok_or_else(|| anyhow!("no play"))?;
        match s.status {
            PlayStage::NeedsYou => {
                println!(
                    "NEEDS YOU: {}. Its screen: {}; its last steps: {}. Get it going with `daichi device \
                     shot|tap|swipe {}`, add a line to {} (the mistake, and what to do instead), then \
                     `daichi ref play {game}` lets it carry on.",
                    s.why.as_deref().unwrap_or("stuck"),
                    folder.join("stuck.png").display(),
                    folder.join("stuck.txt").display(),
                    s.device,
                    folder.join("lessons.md").display(),
                );
                return Ok(());
            }
            PlayStage::Done => {
                println!("done: {}", summary(dir, &s));
                if let Some(words) = s.why.as_deref().filter(|_| s.player_session.is_some()) {
                    println!("The player's last words:\n{words}");
                }
                round_over(game, dir, &s);
                return Ok(());
            }
            PlayStage::Stopped => {
                println!(
                    "stopped{}: {}",
                    s.why
                        .as_deref()
                        .map(|w| format!(" ({w})"))
                        .unwrap_or_default(),
                    summary(dir, &s)
                );
                round_over(game, dir, &s);
                return Ok(());
            }
            PlayStage::Playing if Instant::now() >= until => {
                println!(
                    "still playing (piece {:02}): `daichi ref play {game}` watches again",
                    s.pieces
                );
                return Ok(());
            }
            PlayStage::Playing => std::thread::sleep(Duration::from_secs(3)),
        }
    }
}

/// After a player agent's round: where its notebook is and how the next round starts.
fn round_over(game: &str, dir: &Path, s: &PlayState) {
    if s.player_session.is_none() {
        return;
    }
    println!(
        "Round over. You coach, the player plays: your part is its notebook (how to play this \
         game), {}. See how the round went (its notes above, a strip in {} when you need one) and \
         keep the notebook true about the game: its screens, how things work, how to get stronger. \
         Facts, not orders: the player decides what to try. When it hit a wall (a fight it keeps \
         losing, a stage it can't pass), find every way the game gives to get past one, in the \
         game's own files and the strips, and write them in. A wall isn't \"nothing new\": how a \
         player gets past it is the game's progress, worth filming. `daichi ref play {game}` starts \
         the next round (10 min; `--minutes N` for another length). Stop when the game won't let \
         it go on (out of energy or plays), it's finished, or rounds stop finding anything new.",
        play::notebook(dir).display(),
        play::dir(dir).join("strips").display(),
    );
}
