## What Daichi shows, and what it needs from you

The game is yours to build however you like: plain code, your own folders, any library. It never imports Daichi
and never needs `.daichi/` to build or run. Daichi reads it and links each thing to the line that made it.

<!-- loader -->
Daichi opens a game's places, characters, objects and screens on their own, instantly, without starting the
game: it draws each one straight from its file with the same loader the game uses, the way an engine opens a
scene. The user moves, swaps, recolours and retypes them there, and the edit is saved into the file the game
ships. So **how something looks lives in its file and the kit; code loads it, finds its parts by name and adds
behaviour.** A look that code sets when the thing opens (recolouring, hiding, moving or adding parts) never
shows in Daichi and can't be tuned by hand; motion, effects and what changes during play are code's.
<!-- end -->
<!-- no loader -->
Daichi has no content loader for this game's engine: places, characters, objects, screens and effects are made the
engine's own way, and the user sees them in the running game (and in Play › Scenes, when the engine keeps scenes in files
of its own). What the user can do in every game without you is **tune numbers in Configs, jump to any moment with a
Scenario, and press an Action**. So those three are what make your work something they can open, try and change.
<!-- end -->

| Part | What it is | How you make it | Where the user sees it |
|---|---|---|---|
<!-- loader -->
| **Scene** | a place: what is placed where, on which layer (a level, a hall, a map) | `<id>.scene.json`, which places actors | Play › Scenes |
| **Actor** | a character or object that's placed or reused (an enemy, a chest, a button) | `<id>.actor.json`, built with `content.actor(...)` | Play › Actors |
| **Screen** | a screen, popup or HUD piece | `<id>.screen.json`, shown with `content.screen(...)` | Play › Screens, with a state picker |
| **Kit** | the game's colours, text styles, fonts, sizes and slices | a `kit/` folder: `colors.json`, `texts.json`, `fonts.json`, `sizes.json`, `slices/<folder>/<id>.slice.json` | Play › Kits |
| **Moment** (feel) | the moment's punch: shake, flash, squash, particles, a sound, a floating number | `<id>.feel.json`, played with `content.feel(...)` | Play › Scenarios, as the effects of the moment a Scenario plays |
<!-- end -->
<!-- no loader -->
| **Scene, Actor, Screen, Moment** | a place; a character or object; a screen, popup or HUD piece; a moment's punch (shake, flash, particles, a sound) | the engine's own way | the running game, through a Scenario |
<!-- end -->
| **Config** | what the game is tuned by: speeds, health, timers | `<id>.tuning.json`, read as `daichi-config` shows | Play › Configs, one section per file, each number with its words |
| **Scenario** | the real game played to one moment ("boss fight, full health"); chapters jump to each moment of a longer one | `.daichi/scenarios/<group>/<id>.scenario.ts`, never in the game's code | Play › Game view, one click to jump there |
| **Action** | a button the user clicks while the game runs to change it ("give 1000 coins", "clear save", "unlock every level") | `.daichi/actions/<group>/<id>.action.ts`, never in the game's code | Play › Actions |

<!-- engine -->
- A literal or named constant where it's used is often one the user can change by hand (a size, a speed, a colour).
- How this engine does each of these is in the `daichi-engine` skill, when the game has it: load it first. A game that
  has just got its engine gets that skill, and the others as its engine needs them, with `daichi install`.
<!-- end -->
<!-- loader -->
- `daichi content add` copies a small loader into the game the first time you make one of these files.
  From then on it's the game's own code. The `daichi-content` skill has the file formats; `daichi-play` has scenes
  and actors; `daichi-ui` has screens and the kit; `daichi-test` has Scenarios and Actions.
- A rigged character is placed as a node (`"character": "hero"`) in an actor, scene or screen, so it shows
  where it stands; code gets it by name to play its moves. Rigs are made in `.daichi/characters/<id>/` (the
  `daichi-animation` skill).
- A screen, actor, scene or feel file can name the Scenario that shows it in the real game (`"see": "<id>"`),
  so the user can jump straight to where it appears.
- Something the files can't express yet is worth telling the user about rather than patching in code.
<!-- end -->

Everything else (rules, state, input, physics) is plain code, written however you think best. Daichi can still
let the user tune it:

- The numbers that decide how a system plays or feels (the ones a designer would want to try at other
  values) go in that system's tuning file as you build it, each with words saying what it does, so the user can
  tune the game in Configs without asking you. Keep them few: one knob that drives several numbers beats a row
  for each, and data (ids, option lists, names) is not a Config. Load `daichi-config` the first time you make one.
- Each screen, popup, place and gameplay beat you make or change gets a Scenario (or a chapter of one) that jumps
  there, so the user can open it in one click (`daichi-test`). A tuning file names the Scenario its numbers show
  in with `"see"` (`daichi-config`).
- Prices and rewards, products and ads, sounds, and marks for how far players get each have files of their own, which
  the user edits in that tab (`daichi-economy`, `daichi-monetization`, `daichi-audio`, `daichi-retention`). A game
  with one or two prices can keep them in Configs, beside the numbers they belong to.
<!-- loader -->
  The loader can bring a small part that reads each: `daichi content add economy`, `catalog`, `sound`, `retention`.
<!-- end -->

Only what the game loads ships; raw art and rig sources live in `.daichi/`, tries in the scratch folder.

`.daichi/project.json` says how Daichi opens the game: `engine` (its id; Daichi writes it when you install one it
knows) and `run.client`, the game's page: `{ "vite": ".", "port": 5173 }` when it is on Vite in that folder, else the
command that starts it, `{ "cmd": "npm run serve -- --port $PORT", "port": 5173 }`. A server beside it is one more
command in `run`.
