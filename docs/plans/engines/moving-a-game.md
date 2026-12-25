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

## Phase 2. The old way is gone

Daichi no longer reads `.daichi/content/` (nor `daichi/`, the folder of a `project.json` without a `content` key), and nothing is called `@daichi/runtime` in a game any more.
A game made that way opens, but its Play tab is empty until this is done. In this order:

**1. The packages and the dev server**

- `npm remove @daichi/runtime`, delete `.daichi/runtime/`, and take Daichi's plugin (`daichi()` from `@daichi/runtime/vite`) out of `vite.config`. Daichi adds its link by itself when it starts the game.
- Delete `.daichi/types/` and its line in `tsconfig.json`; delete `daichi.boot.ts` (what it registered for the editor is a Scenario or an Action).
- `project.json`: the `"content"` line goes.
- `daichi content add` copies the content loader into `src/content-loader/`; add the parts the game uses (`economy`, `catalog`, `sound`, `retention`, `characters`).

**2. The files**: from `.daichi/content/` to the game's source, any folder (`src/content/` here)

| Was | Is |
|---|---|
| `ui/<id>.layout.json` and `ui/<id>.states.json` | `<id>.screen.json`, the states in it under `"states"` |
| `actors/<id>.actor.json`, `scenes/<id>.scene.json`, `feel/<id>.feel.json` | the same names |
| `kit/components/<id>.actor.json` | `<id>.actor.json`. Where it is placed, `"actor": "kit/button"` → `"actor": "button"`; its `"kind": "component"` goes |
| `kit/tokens.json` and `kit/slices.json` | `theme.json`, the slices in it under `"slices"`. `daichi content split-kit` then makes a kit folder of it |
| `design` in `project.json` | also in `theme.json` (or `kit/sizes.json`): `"design": { "width": 720, "height": 1280, "match": 0.5 }`. The game lays its screens out by that one |
| `config/<id>.json` | `<id>.tuning.json` |
| `characters/<id>.rig.json` | `<id>.rig.json`; or press **Use in game** again. `<id>.character.json` goes |
| `sheets.json` | `.daichi/sheets.json`; or run `daichi art pack` |
| `economy/`, `catalog/`, `audio/`, `feel/profile.json`, `ops/`, `retention/` | as phase 1 says, above |
| `assets.json`, `ui/flows.json` | gone |

- An id is the name of the file alone: `actors/enemies/slime.actor.json` was `enemies/slime`, now it is `slime`. Two files of a kind can't share a name.
- In a feel file, `"moment"` goes: code plays a file by its name, so a file whose moment had another name is renamed to it (`crit.feel.json`). A sound that played because it had the moment's name becomes a layer: `{ "t": 0, "type": "sound", "sound": "coin" }`.
- Pictures packed in sheets: the loader doesn't load the sheets. The game does, in `preload`, with `this.load.multiatlas(…)` (Daichi's art guide, Pack); content files then draw from them. Without it each picture loads on its own.

**3. The code** (Three.js: the same calls without the scene, after `content.attach({ renderer, scene, camera })`)

| Was | Is |
|---|---|
| `daichi.plugin(content)`, `daichi.create(content, …)`, `import content from "virtual:daichi"` | nothing: `import { content } from "./content-loader"` where it is used |
| `this.daichi.ui.open("shop", data)` | `content.screen(this, "shop", data)` |
| `this.daichi.scene.load("hall")` | `content.scene(this, "hall")` (Phaser only: a Three.js place is laid out in code) |
| `this.daichi.actor("chest", x, y, props)` | `content.actor(this, "chest", x, y, props)` |
| `this.daichi.moment("crit", { at, … })` | `content.feel(this, "crit", target, { amount: 25 })` |
| `this.daichi.config.use("player")`, `config.onChange` | `content.config("player")`, `content.onConfigChange` |
| `this.daichi.sound(id)`, `.music(id)`, `.volume(bus, level)` | `sound.play(id)`, `sound.playMusic(id)`, `sound.volume(bus, level)` from the `sound` part. For the sounds of feel files, once: `content.sounds((id) => sound.play(id))` in Phaser, `sound` in `content.attach` in Three.js |
| `this.daichi.economy`, `.catalog`, `.retention` | the parts of the same names |
| `rigOf(object)`, `loadRigs(…)` | `characters.of(object)`; characters load by themselves |
| `m.update(dt)`, `m.run(…)` (Three.js) | `content.update(dt)` in the game's own loop, where a hit-stop should hold the game too |
| `class Bob extends Behavior` and `new Bob(dino, { … })` | an ordinary class; its numbers in a `.tuning.json` |
| `daichi.scenario(id, …)` in the game | a file, `.daichi/scenarios/<group>/<id>.scenario.ts` |
| `daichi.watch(name, read)` in the game | the same call in a Scenario's `run(game, daichi)` |
| `daichi.onSceneRestart(…)` | nothing |

**4. What Daichi keeps about the game**

- `component:<id>` and `flow:<id>` in `.daichi/` (goldens, releases, docs): `actor:<id>`, or the screen.
- A 2D or 3D character's `source` in `.daichi/characters/<id>/character.json` is a path in the folder the game is served from, like every picture: `"assets/heroes/hero.png"` for `public/assets/heroes/hero.png`.
- A view of a section with a `form` on `.daichi/content/ops/<id>.json` names the tuning file instead. Live ops lists no forms by itself any more: add such a view.
- `.daichi/docs/` → `docs/`.
- Folders an older Daichi wrote for agents: delete `.claude/skills/daichi*` and `.agents/skills/daichi*`, then Settings › Project, **Add to game files** if you use agents outside Daichi.
- `daichi runtime …` and `daichi task measure` are gone from scripts and notes.

**A game that already has a content loader**

- `daichi content update`. In Phaser it also ends an error when the phone turns after a place built with `content.scene` was left. It takes out `core/take.ts` and `core/tuning.ts`. A loader file the game changed itself and that still says `noteLayer(this.runtime.dev, feel, layer)` from
  `core/take` says `builtLayer(feel, layer)` from `content/dev` instead (phase 3 says what the other files in `core/` are called now).
- `project.json`: the `"content"` line goes. `.daichi/content/sheets.json` → `.daichi/sheets.json`.
- `__daichi.watch(…)` in the game or a shared file → `daichi.watch(…)` in a Scenario's `run(game, daichi)`.

**The demos**: `demo/prairie-panic`, `engines/three/demo` and the test game `engines/phaser/test/plain` had only this last part to do.

## Phase 3. The folders

**Every game**

- Delete `.daichi/local/link/`. Daichi's copy is `.daichi/local/kit/` now, and Daichi writes it by itself when it starts the game.
- A game that adds the link in its own `vite.config`: `.daichi/local/link/runtime/vite.js` → `.daichi/local/kit/vite.js`. A check for Daichi's own config in the command: `link/vite.config` → `kit/vite.config`.
- `project.json` says the engine (`"engine": "phaser"` or `"three"`). When it says `other`, Daichi looks in `package.json`; with neither, the game starts without Daichi's link (before, it got Phaser's).

**Every game with a content loader**

- `daichi content update`. The files inside have new places: `core/` is `content/`, `rig/` and `parts/<part>/`. What the game imports (`content-loader`, `content-loader/economy`…) stays where it is.
- Game code that imports a file from inside the loader, or a loader file the game changed itself:

| Was | Is |
|---|---|
| `core/rig/<file>`, `core/rigFiles` | `rig/<file>`, `rig/files` |
| `core/economy`, `core/catalog` | `parts/economy/economy`, `parts/catalog/catalog` |
| `core/sound`, `core/audio` | `parts/sound/sound`, `parts/sound/audio` |
| `core/retention`, `core/splitTests`, `core/playtest`, `core/strip` | `parts/retention/<file>` |
| every other `core/<file>` | `content/<file>` |

- Old files that a changed loader file still imports stay, and the command names them. Correct the imports and run `daichi content update` once more: they go.
- A file in `core/` that the game changed itself stays too (the command says `kept`), but nothing uses it any more: make the same change in the file at its new place, then delete the old one.

**The demos**: `demo/prairie-panic` is `engines/phaser/demo` now. Its `vite.config.ts` and the imports in its own `phaser/feel.ts` changed as above. In both demos `daichi content update` did the rest.

## Phase 4. Rust knows no engine

**Every game**, in `.daichi/project.json`:

- `"engine": "other"` goes. Write the engine's id (`"phaser"`, `"three"`, or any other), or leave the line out: Daichi then looks for one when it opens the game, and writes it there.
- `run.client` is the game's page, also when another program in `run` stands first. A game on Vite says the folder Vite runs in: `"client": { "vite": ".", "port": 5173 }` instead of `"cmd": "npm run dev"`; for a
  game in a subfolder `{ "vite": "client", "port": 5173 }`, without `"cwd"`. Daichi starts that folder's own Vite with the game's own `vite.config`.
  - What the npm script gave Vite (`--host`, `--mode`, variables) goes in `vite.config`. A config with another name is renamed, or the page keeps a `"cmd"`.
  - A server the page needs is one more entry in `run`, with a `"cmd"` and a `"port"` of its own.
- Any other page keeps `"cmd"`. With `$PORT` in it, Daichi can start it on another port when the first is taken.
- `.daichi/local/kit/vite.config.mjs` and `DAICHI_GAME_VITE_CONFIG` are gone: take what loads them out of the game's `vite.config` and scripts. Only a game that starts Vite itself, under `"cmd"`, still adds `.daichi/local/kit/vite.js`.

**A game in a subfolder**

- `daichi content add` puts the loader in that folder's source (`client/src/content-loader/`). One that landed in `src/` beside it is moved there, or deleted.
- What Daichi keeps names files from the project's folder: `client/src/content/hall.scene.json`, not `src/content/hall.scene.json`.

**What Daichi keeps about the game**

- `.daichi/hand-edits.json` says which call a value stands in by its name (`"call": { "name": "add.image", … }`), without `form`, `factory` and `code`. Delete the file: it only lists edits that are still to be looked at.
- A Scenario, an Action or a check that read `DAICHI_TOKEN` no longer gets it.

**The demos** and the test games: `"run"` in their `project.json`. `engines/phaser/demo` also lost what loaded Daichi's plugin by hand in its `vite.config.ts`.

## Phase 5. One link

**Every game with a content loader**

- `daichi content update`. In Three.js the loader's clock (`three/loop.ts`) only plays now: `paused`, `scale`, `pause()`, `resume()`, `step()`, `timescale()`, `stop()` and `clear()` are gone, and `update` no longer
  gives 0 while Daichi pauses, because then no frame comes at all. A game that used them for a pause menu of its own keeps its own switch.
- In `dom/ui.ts` `setSafeArea()`, `adopt()` and `openLayouts()` are gone. A phone's safe area comes with the page's address.

**What a game did because of Daichi's pause** goes: Daichi holds the page's time, so frames, timers, clocks, tweens, physics and sound stop by themselves, whatever the game is made with. In slow motion all of it is slower but the sound.

**Scenarios and Actions**

- An Action or a Scenario run without its boxes filled in gets the `default` of each input. Code that made up for a missing one (`inputs.amount ?? 100`) can go.
- `daichi.settled()` in Phaser waits for tweens with an end, fades, pans and zooms. It no longer waits for a shake or a flash.
- A Scenario that isn't there after 40 s has failed, and Daichi says what it waited for.
- A `vite.config` that tells Vite not to watch `.daichi/` (`server.watch.ignored`) loses that line: with it, a Scenario or Action written while the game runs isn't found until the game is started again.

**The demos**: `daichi content update`, and that line in `engines/phaser/demo/vite.config.ts`.

## Phase 6. The app knows no engine

**Every Phaser game with a content loader**: `daichi content update`. With the older copy a click in Scene view doesn't know the game's screens from its other things, so a screen isn't picked first.

**The demos**: `daichi content update` in `engines/phaser/demo`.

## Phase 7. Bring your own engine

Nothing must change. What a game can do now:

- Live numbers without a Scenario: `.daichi/game/link.ts` with `import { watch } from "@daichi/kit"` and `watch({ score: () => game.score })`.
- A game on Vite without a content loader that imports its `<id>.tuning.json` feels a slider at once; the page no longer loads again when the number is saved. A number the game copies at its start counts from the next one: read it
  where it is used.
- A game with a `.daichi/engine/` folder of its own uses that one, not Daichi's for the same engine.

## Phase 8. Teach it, and use it again

Nothing must change. `daichi init --engine` takes what `daichi engine use` takes: a name, or a folder that has an engine.

## Phase 10. PixiJS, and one character player for every web engine

**A Phaser or Three.js game with Daichi's 2D characters**: `daichi content update`. What the engines did each on their own is now in four new files in the loader's `rig/` (`character.ts`, `runs.ts`, `cut.ts`, `gameFiles.ts`), and the
engine's own `rig.ts` only draws. A game that changed its `rig.ts` keeps its copy, which goes on working. After it:

- `characters.load(…)` is done when the picture is there too, so a character is never invisible in its first frames.
- Masks and the `screen` blend are drawn; before, no engine did.
- Three.js: `daichi:beat` hands over the beat itself (`e.kind`, `e.value`, `e.move`), as Phaser does, no longer in `e.beat`. A character is one mesh for each blend and colour, no longer always one.

**The demos**: `daichi content update` in `engines/phaser/demo`.
