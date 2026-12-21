# Study › Play: an agent plays a game the user brought and films what makes it

21 December 2026 · built for Android (steps 1–3 below); web games and iOS still to come · prototype:
`~/Desktop/Projects/game-runner/free.mts` (outside this repo)

## Why

Study reads a game's files: tables, art, tutorial scripts. Files can't show how the game plays: the loop from
moment to moment, effects, reward screens, the order things unlock. Today that takes a person playing and
recording. With Play, the game the user brought is played on this computer and filmed in pieces. The pieces land on
the game's Study page, and the study agent turns the best moments into the page's areas.

## What the prototype showed

Sword x Staff on an Android phone emulator, Qwen3.8-27B on this PC's two GPUs as the cheap player, Claude Opus as
the smart one.

| Run | How | Player | Claude | Notional $ | Result |
|---|---|---|---|---|---|
| run 1 | Claude gives step-by-step orders | 30 min | 40 min | 18.3 | 19 jobs, 7 stuck |
| run 2 | same, aim fixed | 16 min | 18 min | 8.6 | 9 jobs, 2 stuck |
| free 1 | player picks what to try; Claude only when stuck and at the end | 56 min | 13 min | 11.1 | 26 pieces: boss fight, class, gacha, level-up, an island finished and the next reached; 38 entries new against runs 1–2 |
| free 3 (stopped at 21 min) | free 1 + "nothing new" check + Call for help | 19 min | 3 min | 1.5 | 8 pieces; papa called 3 times (twice by the check, once by the player itself), about a minute each; his lessons were general ("name the screen by its fixed marks before acting") |
| Daichi, Direct (10 min) | built into Daichi, Claude Code as papa through `daichi ref play` and `daichi device` | 11 min | 1 min | — | 6 clips with sound; the player called for help 3 times, each fixed with one or two taps and a lesson |

The lesson: **don't direct the cheap player step by step.** Let it explore, and bring in the smart one only when
it's stuck. In free 1 about 25 of the 56 minutes went into loops (a tutorial lock, one dialogue line tapped 43
times, back and forth between two screens). The "nothing new" check below is aimed at those.

## The choice: Settings · Agent › Player

One row on Settings · Agent, under Image, Video and Sound, with two ways:

| Way | Who plays | Who helps | Setup | Cost |
|---|---|---|---|---|
| **Agent** (default) | the study agent plays itself | no one: it's the smart one | none | every tap is a turn of the big model |
| **Direct** | Midscene with a model that reads pictures | the study agent ("papa") | a model address | the cheap model; the agent only when stuck |

Direct asks for what Midscene asks for: the model's **address** (the OpenAI-style address every model server and
cloud service speaks), its **name**, its **kind** (Midscene's families: Qwen, Gemini, GPT, Doubao, UI-TARS, GLM),
and a **key** when the service needs one (the `play` key, kept with Daichi's other keys). On this PC: our vLLM
address, `qwen3.8-27b`, kind `qwen3.6`. Claude can't be the Direct player: Midscene doesn't support it. Cloud
services that sell such models (OpenRouter, Alibaba's Qwen, Google's Gemini) can come later as presets; "your own
address" covers them today.

## What both ways share

**Where the game runs.** The game open on a phone or emulator (`daichi ref phone open` installs and opens it);
`--device` picks one when more than one is on.

**Filming.** One recording runs for the whole play, so whatever happens, papa's taps included, is on film. It is
kept outside the game's folder while it grows (the OS temp folder), and each piece is cut out of it as
`media/clips/play-<nn>.mp4` in the game's reference folder as soon as the next one starts, numbered after any
earlier play's. Study's See all shows them as clips, with nothing to list. Beside each, `play/strips/play-<nn>.png`
holds one frame per second, 12 to a row, for the agent to watch. The recording is deleted when the play ends.

Android films with **scrcpy**, not `screenrecord`:

| | `screenrecord` (Studio's Record) | scrcpy (Play) |
|---|---|---|
| Length | stops by itself at 3 minutes | no limit |
| Sound | none | yes (Opus): `--audio-source=playback` films the apps' own sound whatever the phone's volume (Android 13+) |
| Size | full screen, large files | 720×1600 at 3 Mbit/s, a keyframe every 2 s: about 57 frames a second, about 22 MB a minute |
| Window | none | none (`--no-window --no-control`) |

Cutting a piece out takes about a tenth of a second (`ffmpeg -c copy`, no re-encoding). Daichi already installs
scrcpy (Setup › Toolchains, for Mirror); Play asks for it the same way. Studio's Record stays on `screenrecord` for
now; moving it to scrcpy is a separate change.

**The play folder.** Beside the clips, `play/` keeps what a play needs and Study doesn't list: `state.json` (way,
device, playing / needs-you / done / stopped, why, pieces, the player's and the agent's seconds), `notes.md` (a
line per piece), `playbook.md` and `lessons.md` (Direct), `strips/`, and for Direct `stuck.png`, `stuck.txt` (its
last screen and steps) and `player.log`.

## The Agent way

The study agent runs `daichi ref play <game> --minutes 60`. Daichi starts filming and returns at once with how to
play. The agent looks with `daichi device shot <device>` (a screenshot; it prints the file and its size in pixels)
and acts with `daichi device tap|swipe|type`. Before each new thing it tries it runs `daichi ref play <game> --note
"what I try"`: the note is a line in `notes.md` and starts a new clip. It ends with `--stop`, or the time runs out.
There are no checks: it sees its own mistakes, as everywhere else in Daichi.

## A player agent, in rounds

21 December 2026. With Agent picked, Settings · Agent › Player also says **which agent plays** (any that can
code: Claude Code, Codex, OMP…; empty is the study agent). A test the same day had Qwen3.8-27B in OMP play
Sword x Staff for 10 minutes with a screenshot, a tap by words (Midscene aiming, 15 of 17 hit), the game's
study to look things up in (it read the tutorial scripts to learn how fights start) and its own notebook: it
never got stuck, and the notebook it wrote was true and tidy. It was slow (about 25 moves in 10 minutes).

- **Same agent as the study agent**: it plays itself, as above; `daichi ref play` also tells it to let a helper
  agent (a subagent) play in rounds when it can, so its own conversation stays light.
- **Another agent**: the study agent watches. Each `daichi ref play <game>` is a round of 10 minutes
  (`ROUND_MINUTES`; `--minutes` for another length): the daemon starts filming and a session of the player agent (job `intake.play`, role
  `player`, a lean brief from `sections/play-brief.md`, shown under the study agent's session), and the
  command waits and prints the player's notes. The round ends when the player's session ends its turn, or when
  its time is up, when the daemon stops it. The command reports, with the player's last words, and the study
  agent coaches: it keeps the notebook true about the game (facts, not orders: the player decides what to
  try), and when the player hits a wall it finds in the game's files and the strips every way past one and
  writes them in. It doesn't take the phone itself: it would keep playing on the expensive model.
- **The notebook**, `play/game-sense.md`: how to play this game (screens and the ways between them, how
  popups and tutorials close, what works, where the limits are). Each round reads it first and keeps it, so
  the next one starts where the last one got to: the game sense lives there, not in the model.
- **When to stop** is the study agent's call: the game won't let it go on (out of energy or plays), it is
  finished, or rounds stop finding anything new. Nothing stops it automatically. A wall isn't "nothing
  new": getting past it is the game's progress, worth filming. The first overnight study (Clash of Critters,
  11 rounds) stopped at a boss it kept losing: the study agent had written "just press Battle" into the
  notebook to save time, so the player never changed its team, and Daichi's words ("a light look", "nothing
  new") read as a reason to stop. The words now say the above, with no check added.
- **Tap by words**: `daichi device tap <device> "the red X"` asks the Player model's address (the Direct
  fields, optional with Agent) where the thing is (`play.aim`, `play-aim.mjs`: Midscene's locate), then taps
  there. `daichi device tap <device> X Y` works as before.

Not tested yet end to end inside Daichi (the test above ran by hand); the first overnight study is that test.

## The Direct way

1. **Playbook.** The study agent writes `play/playbook.md` from the study: how to get around, what never to tap
   (shop, prices, settings, accounts). It's short, because the player reads it before every piece.
2. **Start.** `daichi ref play <game> --minutes 60`. The daemon starts filming and the player, and the command
   waits and prints the notes as they come ("- piece 06: …"). An agent's command can't run for an hour, so it
   returns after 8 minutes and the agent runs it again to keep watching, as with `daichi pic ai`.
3. **Pieces.** The player plays pieces of 150 seconds. Each piece is a fresh Midscene agent with the playbook,
   the lessons and the last 12 notes, and is asked to try something it hasn't tried yet. It can't use the phone's
   back or home buttons or a raw shell (back closed the game once).
4. **Nothing new.** After every tap, the new screen is compared with the screens before the last 8 taps (how
   alike two pictures are, SSIM, the same above 0.9; 8 comparisons take about 0.2 s). When it matches one of them,
   the player is told so. After 6 in a row, when the player presses **Call for help**, or when two pieces end on
   the screen they started on, the player waits and the command returns: "NEEDS YOU: <why>", with its last screen
   and steps. When its time is already up it just ends.
5. **Papa.** The study agent looks (`daichi device shot`), gets it going with a tap or two (`daichi device tap`), and
   adds one line to `lessons.md`: the mistake and what to do instead. Running `daichi ref play <game>` again lets
   the player carry on.
6. **End.** When the time is up the command says so with the clip count and the minutes. The agent watches the
   strips and clips and writes the Study page.

The "nothing new" count is the only check, and it doesn't judge the agent's work. It tells the cheap player what
happened and calls the agent. The user chose it after free 1 lost 25 minutes in loops. The Agent way has none.

## Where it lives in the code

- **Settings.** `crates/engine/src/settings.rs`: `Settings.play`, a `Play` (`way`, `address`, `model`, `family`)
  with `PlayWay` Agent / Direct. `apps/web/src/areas/settings/Agent.tsx`: the `PlayRow`.
- **Device tools.** `crates/build`: `devices::Input` (tap, swipe, text), `devices::interrupt` (stops a recording
  the way Ctrl+C does, so its file is whole), and two `Platform` methods, `input` and `record`, which Android
  implements in `platform/android/adb.rs` (`adb shell input`, scrcpy). CLI: `daichi device shot|tap|swipe|type` in
  `crates/cli/src/device.rs`.
- **Play's state.** `crates/intake/src/play.rs`: `PlayState` in `play/state.json`, the clip and strip paths;
  `GamePage.play` carries it to the page; Study's catalog skips `play/`.
- **The daemon.** `crates/core/src/daemon/play.rs`: `play.start` (start, or let a stuck player carry on),
  `play.state`, `play.note`, `play.stop` (one line each in `crates/core/src/rpc.rs`). It runs the recording, the
  player or the Agent way's clock, cuts the pieces, and stops every play when Daichi closes.
- **The player** (Direct). `crates/core/src/daemon/play-player.mjs`: the prototype's `free.mts` trimmed to the
  loop (papa is the study agent now), built into Daichi, written next to Midscene and run with node. It talks to
  the daemon in JSON lines. Midscene installs like Study's other tools, with a new `Install::Npm` in
  `crates/intake/src/tools.rs` into `~/.daichi/tools/midscene` (about 190 MB; `daichi doctor --install midscene`).
  It can't be bundled into one file because its image library (sharp) is built per OS. Its reports are off.
- **Command.** `daichi ref play <game> [--minutes N] [--device D] [--note TEXT] [--stop]` in
  `crates/cli/src/ref_play.rs`.
- **Study page.** Clips show in See all as they land. While a play runs, a bar on the game's page says who plays,
  how many clips so far, and why it is stuck, with Stop.
- **Guides.** `sections/intake/skill.md` (the command, the two ways, papa's job) and `sections/daichi-skill.md`.

## Order of work

1. ~~**Device tools on Android:** tap, swipe and type; filming with scrcpy; Shot into a chosen folder.~~
2. ~~**The Agent way on Android:** `daichi ref play`, filming into Study, the Settings row.~~
3. ~~**The Direct way on Android:** the player, Midscene's install, the Direct settings, waiting for papa.~~
4. **Web games:** the device is a browser Daichi opens; Midscene's web package for Direct; tap and shot for the
   browser; filming the browser.
5. **iOS:** macOS only; Midscene's iOS package needs WebDriverAgent.

## Tests

- Unit: the play's state round-trips and names its clips; pieces number on from the clips already there.
- Run on the emulator (21 Dec, a throwaway project): the Agent way (2 notes, a swipe, a tap, stop: 2 clips with
  sound and strips) and Direct with local Qwen for 10 minutes (above). Study's See all listed the 8 clips.
- Still to add: a fake player model (a small server answering Midscene with a fixed tap) so the Direct loop runs
  in the test suite with no GPU.

## Open questions

- **Starting with no playbook.** The prototype's playbook came from earlier runs. The next test should start from
  one the study agent writes.
- **Size.** About 1.3 GB an hour. Keep every piece, or only the ones the page cites?
- **Numbers from one game.** 150-second pieces, 8 screens back, 6 taps: kept as numbers at the top of the player,
  tuned after more games.
