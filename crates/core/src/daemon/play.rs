//! Play (plan `study-play`): a game the user brought, played on a phone and filmed into its
//! Study folder. One recording (scrcpy) runs for the whole play; each piece is cut out of it as
//! `media/clips/play-<nn>.mp4`, with a strip of it in `play/strips/` for the agent to watch.
//! Settings · Agent › Play says who plays: the study agent itself (Agent: it looks and taps with
//! `mosim device`, and each `mosim ref play --note` starts a piece), or Midscene with a model at
//! an address (Direct: `play-player.mjs`; when it is stuck the play waits for the agent).

use std::collections::HashMap;
use std::io::{BufRead as _, BufReader, Write as _};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use mosim_build::devices::{self, Device, DeviceState};
use mosim_build::{PlatformId, platform};
use mosim_engine::settings::{Play, PlayWay};
use mosim_intake::play::{self, PlayStage, PlayState};
use mosim_intake::{sources, study, tools};
use mosim_project::Project;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::handlers::blocking;
use super::{Daemon, RpcResult, rpc_error};
use crate::api::RpcErrorCode;

/// The Direct player, written next to Midscene and run with node there.
const PLAYER: &str = include_str!("play-player.mjs");

/// `play.start`: plays a studied game, or lets a stuck Direct play carry on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PlayStartParams {
    pub project: String,
    /// The game, or any part of it.
    pub game: String,
    /// The device's id (`android:emulator-5554`).
    pub device: String,
    /// How long it plays (default 60).
    #[serde(default)]
    #[ts(optional)]
    pub minutes: Option<u32>,
}

/// `play.state`, `play.stop`: one game's play.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PlayGameParams {
    pub project: String,
    pub game: String,
}

/// `play.note`: what the agent tries next (the Agent way); it starts a piece.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct PlayNoteParams {
    pub project: String,
    pub game: String,
    pub text: String,
}

/// The plays running now, one per game folder.
#[derive(Default)]
pub struct Plays {
    runs: Mutex<HashMap<PathBuf, Arc<Run>>>,
}

struct Run {
    game_dir: PathBuf,
    /// Outside the game's folder (Study would refresh as the recording grows): the recording and
    /// the player's screenshots.
    tmp: PathBuf,
    recording: PathBuf,
    began: Instant,
    recorder: Mutex<Option<Child>>,
    player: Mutex<Option<Child>>,
    player_in: Mutex<Option<ChildStdin>>,
    /// Each piece's number and where it starts in the recording (s).
    marks: Mutex<Vec<(u32, f64)>>,
    /// Pieces being cut (each waits for the recording to have its end).
    cuts: Mutex<Vec<JoinHandle<()>>>,
    /// The Agent way's current piece has its note.
    noted: AtomicBool,
    state: Mutex<PlayState>,
    stuck_since: Mutex<Option<Instant>>,
    ffmpeg: PathBuf,
    ended: AtomicBool,
}

fn invalid(message: impl Into<String>) -> super::RpcError {
    rpc_error(RpcErrorCode::Invalid, message)
}

/// `<project>/.mosim/reference/<game>`: where the game's pieces go.
fn game_dir(project: &Project, game: &str) -> RpcResult<PathBuf> {
    let all = sources::list(project);
    let found = study::game_of(&all, game).ok_or_else(|| {
        invalid(format!(
            "no game {game} (games: {})",
            study::games(&all)
                .map(|s| s.id.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ))
    })?;
    Ok(sources::reference_dir(project).join(&found.id))
}

/// The number after the game's last piece, so a second play adds to the first.
fn next_piece(game_dir: &Path) -> u32 {
    std::fs::read_dir(game_dir.join("media/clips"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            name.strip_prefix("play-")?
                .strip_suffix(".mp4")?
                .parse::<u32>()
                .ok()
        })
        .max()
        .map_or(1, |n| n + 1)
}

fn quiet(cmd: &mut Command) -> bool {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

impl Run {
    fn state(&self) -> PlayState {
        self.state.lock().expect("play lock poisoned").clone()
    }

    fn update(&self, change: impl FnOnce(&mut PlayState)) {
        let mut state = self.state.lock().expect("play lock poisoned");
        change(&mut state);
        if let Err(err) = play::write(&self.game_dir, &state) {
            tracing::warn!(%err, "could not save the play's state");
        }
    }

    fn piece(&self) -> Option<u32> {
        self.marks
            .lock()
            .expect("play lock poisoned")
            .last()
            .map(|m| m.0)
    }

    /// Piece `n` starts now: the one before it is cut out once the recording has its end.
    fn mark(self: &Arc<Self>, n: u32) {
        let at = self.began.elapsed().as_secs_f64();
        let (before, count) = {
            let mut marks = self.marks.lock().expect("play lock poisoned");
            let before = marks.last().copied();
            marks.push((n, at));
            (before, marks.len())
        };
        self.update(|s| s.pieces = u32::try_from(count).unwrap_or(u32::MAX));
        if let Some((n, from)) = before {
            let run = Arc::clone(self);
            let cut = std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(4));
                run.cut(n, from, at);
            });
            self.cuts.lock().expect("play lock poisoned").push(cut);
        }
    }

    /// Cuts piece `n` (`from`..`to` s of the recording) into its clip, and its strip.
    fn cut(&self, n: u32, from: f64, to: f64) {
        let clip = play::clip(&self.game_dir, n);
        let strip = play::strip(&self.game_dir, n);
        for dir in [clip.parent(), strip.parent()].into_iter().flatten() {
            let _ = std::fs::create_dir_all(dir);
        }
        let cut = quiet(
            Command::new(&self.ffmpeg)
                .args(["-v", "error", "-y", "-ss", &format!("{from:.2}"), "-i"])
                .arg(&self.recording)
                .args(["-t", &format!("{:.2}", (to - from).max(0.5))])
                .args(["-map", "0", "-c", "copy"])
                .arg(&clip),
        );
        if !cut {
            tracing::warn!(piece = n, "could not cut a piece of the play");
            return;
        }
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let rows = ((to - from) / 12.0).ceil().max(1.0) as u32;
        quiet(
            Command::new(&self.ffmpeg)
                .args(["-v", "error", "-y", "-i"])
                .arg(&clip)
                .args([
                    "-vf",
                    &format!("fps=1,scale=120:-1,tile=12x{rows}"),
                    "-frames:v",
                    "1",
                ])
                .arg(&strip),
        );
    }

    /// One line from the Direct player. True when its time is up.
    fn event(self: &Arc<Self>, line: &str) -> bool {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            return false;
        };
        if let Some(n) = v["piece"].as_u64() {
            self.mark(u32::try_from(n).unwrap_or(u32::MAX));
        } else if let Some(s) = v["seconds"].as_u64() {
            self.update(|st| st.player_seconds += s);
        } else if let Some(why) = v["help"].as_str() {
            *self.stuck_since.lock().expect("play lock poisoned") = Some(Instant::now());
            self.update(|st| {
                st.status = PlayStage::NeedsYou;
                st.why = Some(why.to_owned());
            });
        }
        v["done"] == serde_json::Value::Bool(true)
    }

    /// A stuck Direct play carries on (the agent has got it going).
    fn resume(&self) {
        if self.state().status != PlayStage::NeedsYou {
            return;
        }
        let waited = self
            .stuck_since
            .lock()
            .expect("play lock poisoned")
            .take()
            .map_or(0, |t| t.elapsed().as_secs());
        self.update(|st| {
            st.status = PlayStage::Playing;
            st.why = None;
            st.agent_seconds += waited;
        });
        if let Some(stdin) = self.player_in.lock().expect("play lock poisoned").as_mut() {
            let _ = writeln!(stdin, "go");
            let _ = stdin.flush();
        }
    }

    /// What the agent tries next (Agent way): the first note names the piece the play started
    /// with, each one after starts a piece. A line in `notes.md` either way.
    fn note(self: &Arc<Self>, text: &str) {
        if self.noted.swap(true, Ordering::AcqRel) {
            let next = self.piece().map_or(1, |n| n + 1);
            self.mark(next);
        }
        let n = self.piece().unwrap_or(1);
        let secs = self.began.elapsed().as_secs();
        let line = format!(
            "- piece {n:02} ({}:{:02}): {}\n",
            secs / 60,
            secs % 60,
            text.split_whitespace().collect::<Vec<_>>().join(" ")
        );
        let notes = play::dir(&self.game_dir).join("notes.md");
        let written = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&notes)
            .and_then(|mut f| f.write_all(line.as_bytes()));
        if let Err(err) = written {
            tracing::warn!(%err, "could not write the play's notes");
        }
    }
}

impl Plays {
    fn get(&self, game_dir: &Path) -> Option<Arc<Run>> {
        self.runs
            .lock()
            .expect("plays lock poisoned")
            .get(game_dir)
            .cloned()
    }

    /// Ends a play: the player stops, the recording finishes, its last piece is cut, and the
    /// recording goes.
    fn finish(&self, run: &Arc<Run>, status: PlayStage, why: Option<String>) {
        if run.ended.swap(true, Ordering::AcqRel) {
            return;
        }
        if let Some(mut p) = run.player.lock().expect("play lock poisoned").take() {
            let _ = p.kill();
            let _ = p.wait();
        }
        if let Some(mut r) = run.recorder.lock().expect("play lock poisoned").take() {
            devices::interrupt(&mut r, Duration::from_secs(5));
        }
        let end = run.began.elapsed().as_secs_f64();
        for cut in std::mem::take(&mut *run.cuts.lock().expect("play lock poisoned")) {
            let _ = cut.join();
        }
        let last = run
            .marks
            .lock()
            .expect("play lock poisoned")
            .last()
            .copied();
        if let Some((n, from)) = last {
            run.cut(n, from, end);
        }
        let _ = std::fs::remove_dir_all(&run.tmp);
        run.update(|s| {
            if s.way == PlayWay::Agent {
                s.agent_seconds = run.began.elapsed().as_secs();
            }
            s.status = status;
            s.why = why;
        });
        self.runs
            .lock()
            .expect("plays lock poisoned")
            .remove(&run.game_dir);
    }

    /// Mosim is closing: every play stops where it is.
    pub fn stop_all(&self) {
        let runs: Vec<Arc<Run>> = self
            .runs
            .lock()
            .expect("plays lock poisoned")
            .values()
            .cloned()
            .collect();
        for run in runs {
            self.finish(&run, PlayStage::Stopped, Some("Mosim closed".into()));
        }
    }
}

/// How the Direct player runs: node with Midscene, and the model from Settings.
fn player_command(
    daemon: &Daemon,
    pick: &Play,
    device: &Device,
    game_dir: &Path,
    tmp: &Path,
    ffmpeg: &Path,
) -> RpcResult<Command> {
    if device.platform != PlatformId::Android {
        return Err(invalid(
            "Direct play runs on Android phones for now: pick Agent in Settings · Agent › Play",
        ));
    }
    if [&pick.address, &pick.model, &pick.family]
        .iter()
        .any(|v| v.trim().is_empty())
    {
        return Err(invalid(
            "Direct play needs its model: set the address, model and kind in Settings · Agent › Play (or pick Agent there)",
        ));
    }
    let node = tools::locate("node")
        .ok_or_else(|| invalid("Direct play runs on Node.js: install it from nodejs.org"))?;
    let midscene = tools::locate("midscene").ok_or_else(|| {
        invalid(
            "Direct play needs Midscene (about 200 MB): `mosim doctor --install midscene`, or pick Agent in Settings · Agent › Play",
        )
    })?;
    let script = midscene.join("player.mjs");
    std::fs::write(&script, PLAYER).map_err(super::internal)?;
    let log =
        std::fs::File::create(play::dir(game_dir).join("player.log")).map_err(super::internal)?;
    let mut cmd = Command::new(node);
    cmd.current_dir(&midscene)
        .arg(&script)
        .arg(format!("--dir={}", play::dir(game_dir).display()))
        .arg(format!("--serial={}", device.handle()))
        .arg(format!("--tmp={}", tmp.join("player").display()))
        .arg(format!("--ffmpeg={}", ffmpeg.display()))
        .env("MIDSCENE_MODEL_BASE_URL", pick.address.trim())
        .env("MIDSCENE_MODEL_NAME", pick.model.trim())
        .env("MIDSCENE_MODEL_FAMILY", pick.family.trim())
        .env(
            "MIDSCENE_MODEL_API_KEY",
            daemon.keys.get("play").unwrap_or_else(|| "none".into()),
        )
        .env("MIDSCENE_MODEL_REASONING_ENABLED", "false")
        .env("MIDSCENE_RUN_DIR", tmp.join("midscene"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(log);
    if let Some(adb) = mosim_build::platform::android::sdk::adb() {
        cmd.env("MIDSCENE_ADB_PATH", adb);
    }
    Ok(cmd)
}

/// Starts filming and the player (Direct) or the clock (Agent).
fn start(daemon: &Arc<Daemon>, game_dir: &Path, params: &PlayStartParams) -> RpcResult<Arc<Run>> {
    let settings = daemon.settings();
    let way = settings.play.way;
    let device = devices::all()
        .into_iter()
        .find(|d| d.id == params.device)
        .ok_or_else(|| invalid(format!("no device {}", params.device)))?;
    if device.state != DeviceState::Online {
        return Err(invalid(format!("{} isn't on: start it first", device.name)));
    }
    let plugin = platform::get(device.platform)
        .ok_or_else(|| invalid("that device's platform is unknown"))?;
    let ffmpeg = tools::locate("ffmpeg").ok_or_else(|| {
        invalid("Play cuts its pieces with ffmpeg: `mosim doctor --install ffmpeg`")
    })?;
    let minutes = params.minutes.unwrap_or(60).clamp(1, 600);
    let tmp = std::env::temp_dir()
        .join("mosim-play")
        .join(mosim_engine::util::ascii_slug(
            &game_dir.display().to_string(),
        ));
    std::fs::create_dir_all(play::dir(game_dir)).map_err(super::internal)?;
    std::fs::create_dir_all(&tmp).map_err(super::internal)?;
    let player = match way {
        PlayWay::Direct => Some(player_command(
            daemon,
            &settings.play,
            &device,
            game_dir,
            &tmp,
            &ffmpeg,
        )?),
        PlayWay::Agent => None,
    };
    let recording = tmp.join("recording.mkv");
    let _ = std::fs::remove_file(&recording);
    let recorder = plugin
        .record(&device, &recording)
        .map_err(|e| invalid(e.to_string()))?;
    let first = next_piece(game_dir);
    let run = Arc::new(Run {
        game_dir: game_dir.to_path_buf(),
        tmp,
        recording,
        began: Instant::now(),
        recorder: Mutex::new(Some(recorder)),
        player: Mutex::new(None),
        player_in: Mutex::new(None),
        marks: Mutex::new(Vec::new()),
        cuts: Mutex::new(Vec::new()),
        noted: AtomicBool::new(false),
        state: Mutex::new(PlayState {
            way,
            device: device.id.clone(),
            status: PlayStage::Playing,
            minutes,
            started: mosim_engine::util::now_ms(),
            ..PlayState::default()
        }),
        stuck_since: Mutex::new(None),
        ffmpeg,
        ended: AtomicBool::new(false),
    });
    run.update(|_| {});
    daemon
        .plays
        .runs
        .lock()
        .expect("plays lock poisoned")
        .insert(game_dir.to_path_buf(), Arc::clone(&run));
    go(daemon, &run, player, minutes, first)?;
    Ok(run)
}

/// The player plays and is followed (Direct), or the clock runs (Agent); either ends the play.
fn go(
    daemon: &Arc<Daemon>,
    run: &Arc<Run>,
    player: Option<Command>,
    minutes: u32,
    first: u32,
) -> RpcResult<()> {
    if let Some(mut cmd) = player {
        cmd.arg(format!("--minutes={minutes}"))
            .arg(format!("--first={first}"));
        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                daemon.plays.finish(
                    run,
                    PlayStage::Stopped,
                    Some(format!("the player didn't start: {e}")),
                );
                return Err(invalid(format!("the player didn't start: {e}")));
            }
        };
        let stdout = child.stdout.take();
        *run.player_in.lock().expect("play lock poisoned") = child.stdin.take();
        *run.player.lock().expect("play lock poisoned") = Some(child);
        let (daemon, run) = (Arc::clone(daemon), Arc::clone(run));
        std::thread::spawn(move || {
            let mut done = false;
            if let Some(out) = stdout {
                for line in BufReader::new(out).lines().map_while(Result::ok) {
                    if run.event(&line) {
                        done = true;
                        break;
                    }
                }
            }
            let why = (!done).then(|| {
                let log = std::fs::read_to_string(play::dir(&run.game_dir).join("player.log"))
                    .unwrap_or_default();
                let last = log
                    .lines()
                    .rev()
                    .find(|l| !l.trim().is_empty())
                    .unwrap_or("");
                format!("the player stopped: {}", last.trim())
            });
            let status = if done {
                PlayStage::Done
            } else {
                PlayStage::Stopped
            };
            daemon.plays.finish(&run, status, why);
        });
    } else {
        run.mark(first);
        let (daemon, run) = (Arc::clone(daemon), Arc::clone(run));
        std::thread::spawn(move || {
            let until = Instant::now() + Duration::from_secs(u64::from(minutes) * 60);
            while Instant::now() < until {
                if run.ended.load(Ordering::Acquire) {
                    return;
                }
                std::thread::sleep(Duration::from_secs(2));
            }
            daemon.plays.finish(&run, PlayStage::Done, None);
        });
    }
    Ok(())
}

impl Daemon {
    pub(crate) async fn play_start(
        self: &Arc<Self>,
        params: PlayStartParams,
    ) -> RpcResult<PlayState> {
        let handle = self.project(&params.project)?;
        let daemon = Arc::clone(self);
        blocking(move || {
            let dir = game_dir(&handle.project(), &params.game)?;
            if let Some(run) = daemon.plays.get(&dir) {
                run.resume();
                return Ok(run.state());
            }
            Ok(start(&daemon, &dir, &params)?.state())
        })
        .await
    }

    /// The game's play: the running one, else the last one saved (a play Mosim was closed in
    /// the middle of reads as stopped).
    pub(crate) async fn play_state(
        self: &Arc<Self>,
        params: PlayGameParams,
    ) -> RpcResult<Option<PlayState>> {
        let handle = self.project(&params.project)?;
        let daemon = Arc::clone(self);
        blocking(move || {
            let dir = game_dir(&handle.project(), &params.game)?;
            if let Some(run) = daemon.plays.get(&dir) {
                return Ok(Some(run.state()));
            }
            Ok(play::read(&dir).map(|mut s| {
                if s.live() {
                    s.status = PlayStage::Stopped;
                    s.why = Some("Mosim closed during the play".into());
                }
                s
            }))
        })
        .await
    }

    pub(crate) async fn play_note(
        self: &Arc<Self>,
        params: PlayNoteParams,
    ) -> RpcResult<PlayState> {
        let handle = self.project(&params.project)?;
        let daemon = Arc::clone(self);
        blocking(move || {
            let dir = game_dir(&handle.project(), &params.game)?;
            let run = daemon
                .plays
                .get(&dir)
                .ok_or_else(|| invalid("no play running for that game: `mosim ref play` first"))?;
            run.note(&params.text);
            Ok(run.state())
        })
        .await
    }

    pub(crate) async fn play_stop(
        self: &Arc<Self>,
        params: PlayGameParams,
    ) -> RpcResult<Option<PlayState>> {
        let handle = self.project(&params.project)?;
        let daemon = Arc::clone(self);
        blocking(move || {
            let dir = game_dir(&handle.project(), &params.game)?;
            if let Some(run) = daemon.plays.get(&dir) {
                daemon.plays.finish(&run, PlayStage::Stopped, None);
                return Ok(Some(run.state()));
            }
            // One Mosim was closed in the middle of: saved as stopped.
            let state = play::read(&dir).map(|mut s| {
                if s.live() {
                    s.status = PlayStage::Stopped;
                    s.why = Some("Mosim closed during the play".into());
                    let _ = play::write(&dir, &s);
                }
                s
            });
            Ok(state)
        })
        .await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pieces_follow_the_ones_already_filmed() {
        let game = tempfile::tempdir().unwrap();
        assert_eq!(next_piece(game.path()), 1);
        let clips = game.path().join("media/clips");
        std::fs::create_dir_all(&clips).unwrap();
        for name in ["play-01.mp4", "play-07.mp4", "boss.mp4", "play-x.mp4"] {
            std::fs::write(clips.join(name), b"").unwrap();
        }
        assert_eq!(next_piece(game.path()), 8);
    }
}
