# What a game made with an older Daichi changes by hand

One line per change, in the phase of [refactor.md](refactor.md) that made it. Daichi carries nothing over by itself.

## Phase 1. A plain game can do everything

**Every game with a content loader**

- `daichi content update` (and `--force` where the game never meant to change the copy). With the older copy a saved content file loads the page
  again, and Daichi can't play a moment's sound.
- Characters placed in content files (`"character": "wren"`) draw themselves now, once the code imports `content-loader/characters`. Take out code that made
  them beside the file: `characters.of(<the holder or what code got>)` is the one that stands there.
- An effect played on a character starts from the middle of its body now, before from its feet: a character has the box of what is drawn. An effect that made up for that with an `offset` loses it.
- A picture in a content file is a path in the folder the game is served from: `"assets/ui/gem.png"` for `public/assets/ui/gem.png`. A game that left out the folder of
  `assets.images` writes the whole path.

**What Daichi knows about players is Daichi's**

- `.daichi/content/retention/` → `.daichi/retention/`.
- `.daichi/content/feel/reference.json` → `.daichi/reference/<source>/feel.json`.

**What the game reads is the game's**, in any folder of its source with the same name:

- `.daichi/content/economy/` → `src/economy/`, and `daichi content add economy`: `import { economy } from "<loader>/economy"` instead of `this.daichi.economy`.
  Its lists are `currencies`, `sources`, `sinks`, `unlocks` and `tuning`; any other list (`skus.json`) becomes a table, `economy/skus.csv`.
- A trigger in the catalog says when with `when` (an event's name or conditions) and `screen`; `on` and `moment` beside them are no longer read.
- `.daichi/content/catalog/monetization.json` → `src/catalog/monetization.json`, and `daichi content add catalog`.
- `.daichi/content/audio/{events,buses}.json` → `src/audio/`, and `daichi content add sound`. A clip is a path in `public/` (`"sounds/coin.mp3"`), without `assets.audio` in front.
- `.daichi/content/feel/profile.json` → `src/feel/profile.json`.
- `.daichi/content/ops/split-tests.json` → `split-tests.json` in the source, and `retention.splitTests(content)` once before the game reads its numbers.
- `.daichi/content/ops/<id>.json` with a schema of its own → `<id>.tuning.json` (its `knobs` are the names and ranges).
- A reference's `mapping.json` names the files by their path in the game: `"file": "src/economy/sources.json"`, not `"economy/sources.json"`.

**Marks and bots**

- `daichi content add retention`: `import { retention } from "<loader>/retention"` instead of `this.daichi.retention`.
- `retention.driver("forest-1", { … })` in game code → `export const bot = { … }` in the Scenario with the level's id.
- A build target's `"playtest": true` goes. `collect` alone makes a playtest build. A build made by hand sets `VITE_PLAYTEST_URL`.

**Not carried, because nothing used it**: `ui/flows.json`, `assets.json` (other names for files), `daichi.boot.ts`, sprite-sheet and 3D characters as `<id>.character.json`.

**The two demos**

- `demo/prairie-panic`: prices, rewards and price curves went from the tuning files and `arena.ts` to `src/content/economy/`; `boot.ts` and `arena.ts` lost their own way of placing
  characters. After the eighth level a price stays where it is (the curve's last row); before, it grew without end. Its `content-loader/phaser/feel.ts` stays the game's own version.
- `engines/three/demo`: `src/sound.ts` went, `src/content/audio/` says what plays; the sounds of a pickup and a crash are layers of those effects.
