//! `mosim ref play` (plan `study-play`): plays a studied game on a phone and films it into the
//! game's Study folder, a clip per piece. Who plays is Settings · Agent › Play: the agent itself
//! (it looks and taps with `mosim device`), or Midscene with a model (Direct: this waits while
//! it plays, and returns when it needs the agent).

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use anyhow::{Result, anyhow, bail};
use mosim_build::devices::{self, DeviceKind, DeviceState};
use mosim_intake::play::{self, PlayStage, PlayState};
use mosim_intake::{sources, study};
use mosim_project::Project;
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
        [] => bail!("no phone or emulator is on: start one (`mosim device list`)"),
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
    let s = state_of(daemon_client::call("play.start", &params)?)?
        .ok_or_else(|| anyhow!("the play didn't start"))?;
    let folder = play::dir(&dir);
    if s.way == mosim_engine::settings::PlayWay::Agent {
        println!(
            "Filming {} for {} min (until you stop). You play: look with `mosim device shot {device}`, act \
             with `mosim device tap {device} X Y` (swipe, type). Before each new thing you try: \
             `mosim ref play {} --note \"what you try\"`: each note starts a clip and is a line in {}. \
             Done: `mosim ref play {} --stop`.",
            s.device,
            s.minutes,
            args.game,
            folder.join("notes.md").display(),
            args.game,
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
                    "NEEDS YOU: {}. Its screen: {}; its last steps: {}. Get it going with `mosim device \
                     shot|tap|swipe {}`, add a line to {} (the mistake, and what to do instead), then \
                     `mosim ref play {game}` lets it carry on.",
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
                return Ok(());
            }
            PlayStage::Playing if Instant::now() >= until => {
                println!(
                    "still playing (piece {:02}): `mosim ref play {game}` watches again",
                    s.pieces
                );
                return Ok(());
            }
            PlayStage::Playing => std::thread::sleep(Duration::from_secs(3)),
        }
    }
}
