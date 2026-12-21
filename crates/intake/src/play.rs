//! Play (plan `study-play`): a game the user brought, played on a phone and filmed into its
//! Study folder. Its pieces are `media/clips/play-<nn>.mp4`, which Study shows like any clip;
//! `play/` beside them keeps what the play needs and Study doesn't list: `state.json` (this),
//! `notes.md` (a line per piece), `playbook.md` and `lessons.md` (the Direct player reads them),
//! and `strips/` (each piece at one frame a second, for the agent to watch).

use std::path::{Path, PathBuf};

use daichi_engine::settings::PlayWay;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "kebab-case")]
#[ts(export)]
pub enum PlayStage {
    #[default]
    Playing,
    /// The Direct player is stuck or asked for help: the study agent gets it going again.
    NeedsYou,
    /// Its time is up.
    Done,
    Stopped,
}

/// A play's state, kept in `play/state.json`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase", default)]
#[ts(export)]
pub struct PlayState {
    pub way: PlayWay,
    /// `android:emulator-5554`.
    pub device: String,
    pub status: PlayStage,
    /// What the player needs, or why it stopped.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub why: Option<String>,
    /// Pieces filmed so far.
    pub pieces: u32,
    pub minutes: u32,
    /// Unix ms.
    #[ts(type = "number")]
    pub started: u64,
    /// The Direct player's playing time.
    #[ts(type = "number")]
    pub player_seconds: u64,
    /// The agent's: all of an Agent play; the stuck times of a Direct one.
    #[ts(type = "number")]
    pub agent_seconds: u64,
    /// The player agent's session playing this round, when another agent than the study agent
    /// plays (Settings · Agent › Player).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub player_session: Option<String>,
}

impl PlayState {
    /// Still going: playing, or waiting for the agent.
    #[must_use]
    pub fn live(&self) -> bool {
        matches!(self.status, PlayStage::Playing | PlayStage::NeedsYou)
    }
}

/// The player agent's notebook, read and kept by each round: `<game>/play/game-sense.md`.
#[must_use]
pub fn notebook(game_dir: &Path) -> PathBuf {
    dir(game_dir).join("game-sense.md")
}

/// `<game>/play/`.
#[must_use]
pub fn dir(game_dir: &Path) -> PathBuf {
    game_dir.join("play")
}

/// Piece `n` (from 1): `<game>/media/clips/play-07.mp4`.
#[must_use]
pub fn clip(game_dir: &Path, n: u32) -> PathBuf {
    game_dir.join(format!("media/clips/play-{n:02}.mp4"))
}

/// Piece `n` at one frame a second, 12 to a row: `<game>/play/strips/play-07.png`.
#[must_use]
pub fn strip(game_dir: &Path, n: u32) -> PathBuf {
    dir(game_dir).join(format!("strips/play-{n:02}.png"))
}

/// The play in a game's folder, if it ever played.
#[must_use]
pub fn read(game_dir: &Path) -> Option<PlayState> {
    let text = std::fs::read_to_string(dir(game_dir).join("state.json")).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn write(game_dir: &Path, state: &PlayState) -> std::io::Result<()> {
    let dir = dir(game_dir);
    std::fs::create_dir_all(&dir)?;
    let text = serde_json::to_string_pretty(state).map_err(std::io::Error::other)?;
    std::fs::write(dir.join("state.json"), text + "\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_round_trips_and_pieces_are_named_by_number() {
        let game = tempfile::tempdir().unwrap();
        assert!(read(game.path()).is_none());
        let state = PlayState {
            way: PlayWay::Direct,
            device: "android:emulator-5554".into(),
            status: PlayStage::NeedsYou,
            why: Some("6 taps in a row brought nothing new".into()),
            pieces: 3,
            minutes: 60,
            started: 1,
            player_seconds: 420,
            agent_seconds: 50,
            player_session: Some("s-player".into()),
        };
        write(game.path(), &state).unwrap();
        assert_eq!(read(game.path()), Some(state.clone()));
        assert!(state.live());
        assert!(
            clip(game.path(), 7).ends_with("media/clips/play-07.mp4"),
            "{:?}",
            clip(game.path(), 7)
        );
        assert!(strip(game.path(), 12).ends_with("play/strips/play-12.png"));
    }
}
