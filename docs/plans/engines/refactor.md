# The engine refactor

24 December 2026. What Daichi becomes, and in which order. **Where [phases.md](phases.md), [pattern.md](pattern.md) or an engine's plan says something
else, this page wins.** Those pages stay useful for the why, and for what was tried. How an agent brings an engine is in
[bring-an-engine.md](bring-an-engine.md). What a game made with an older Daichi must change by hand goes in `moving-a-game.md`, one line each, in the phase that
makes the change.

1. [The idea](#1-the-idea) · 2. [The folders](#2-the-folders) · 3. [The contract](#3-the-contract) · 4. [The phases](#4-the-phases) ·
5. [What each file becomes](#5-what-each-file-becomes) · 6. [Broken today](#6-broken-today) · 7. [Questions for the owner](#7-questions-for-the-owner)

## 1. The idea

- **Everything about one engine is in one folder, `engines/<id>/`, and nowhere else.** Phaser and Three.js too. Daichi's own code names no engine.
- **One contract for all of them.** An engine says plain facts (`engine.json`) and fills a few functions (hooks). A game's own engine folder
  (`.daichi/engine/`) has the same shape and uses the same contract.
- **One link.** The code that joins a running game to Daichi exists once (the kit). An engine only says where things are.
- **One way into a game.** The older way, a game that depends on `@daichi/runtime` and keeps a `.daichi/content/` folder, leaves first. Carrying two ways through
  every later phase would double the work, and nothing new uses the old one.
- **A thing is said once.** The engine is what `project.json` says. How to start the game is what `project.json` says. Nothing is guessed from other files later.

## 2. The folders

```
engines/                      one folder for each engine; adding an engine is adding a folder
  README.md                   the shape of a folder, how to add one
  phaser/
    engine.json               the facts: name, how to recognise it, what works
    code.json                 how code makes this engine's objects, so a drag can be written back into it
    package.json              @daichi/engine-phaser: its own packages, typecheck and tests
    link/                     while Daichi has the game open: where things are in a running game (the hooks)
      index.ts                finds the game and joins it
    editor/                   Scene view: handles, dragging, what an edit writes
    stage.ts                  Scene view of one scene, actor or screen, without the game
    loader/                   becomes the game's own code (`daichi content add`)
      index.ts                `content`: scenes, actors, screens, moments, configs
      characters.ts           `characters`: Daichi's 2D characters
    guide/                    what agents read
      guide.md                the skill `daichi-engine`
      content.md, play.md …   the engine's part of the shared skill of that name
    demo/                     a small finished game
    test/                     games the engines' test plays, and what they answered
  three/  pixi/  babylon/  …  the same shape. A part an engine doesn't have is simply not there

kit/                          @daichi/kit: runs in a game's page while Daichi has it open. Never in a release
  src/
    index.ts                  join(), ready(hooks), watch(), log(), error()
    hooks.ts                  the contract with an engine
    messages.ts               what the page and Daichi say to each other
    link.ts                   the connection: joins, joins again, says everything again
    clock.ts                  the page's time: pause, step, speed
    scenarios.ts  actions.ts  toolkit.ts  tuning.ts
    console.ts  capture.ts  recorder.ts  take.ts  trace.ts  stats.ts
    vite.ts                   the Vite plugin that puts all this in the page
    page.ts                   the same for a page that isn't on Vite (built into one file, kit.js)
    serve.ts                  a small page server for engines with their own build

runtime/                      @daichi/runtime: what a game may ship. Names no engine, knows nothing of the kit
  src/
    content/                  content files and what they mean: layout, configs, moments, patches
    rig/                      the 2D character player
    dom/                      screens as HTML, for engines that draw only the world
    parts/                    economy, catalog, retention, sound events: added one by one
  tools/                      programs Daichi runs with Node: animation, layout check, retention

crates/   apps/   sections/   as today, naming no engine
schemas/                      once (today there is a second copy in runtime/)
tests/engines/                plays every test game through the real Daichi and compares the answers
```

The three names answer one question each: **kit** talks to Daichi and never ships; **runtime** ships and never talks to Daichi; **engines** is the only place
that knows an engine. The kit may use the runtime. The runtime uses neither of the others.

**In a game**

```
.daichi/engine/               an engine pack of the game's own: the same shape as engines/<id>/. It wins over a built-in one
.daichi/game/                 this game's side of it: hands the running game to the pack, live values, this game's guide
.daichi/local/kit/            Daichi's copy of kit/, runtime/ and the built-in engine's folder. Written by Daichi, not in git
src/content-loader/           the engine's loader/ and what it uses of runtime/. The game's own code from then on
```

### Does `engines/` at the top fit the tools?

Yes. What it takes:

| Tool | What it takes |
|---|---|
| npm workspaces | `"workspaces": ["apps/*", "kit", "runtime", "engines/*"]`. npm skips folders without a `package.json` (Godot needs none). A demo inside has its own `package.json` and lock file and isn't part of the workspace [tried with `engines/three/demo`] |
| TypeScript | packages import each other by name (`@daichi/kit`, `@daichi/runtime/content/layout`), through `exports`. Each has its own `tsconfig.json`; `npm run typecheck` runs them all |
| Rust | `crates/project/build.rs` puts every `engines/*/` in the program (without `demo/`, `test/`, `*.test.ts`), the way `crates/engine/build.rs` does with `runtime/` today. **No list to add a line to** |
| Games on Vite | names don't resolve in a game, so the plugin resolves `@daichi/kit` and `@daichi/runtime/…` to the copy in `.daichi/local/kit/`: one `resolveId`, also for a game's own pack |
| `daichi content add` | follows the imports as today, and writes `@daichi/runtime/…` as a relative path, so the copied code depends on nothing |
| The app's stage page | `import.meta.glob("../../../engines/*/stage.ts")`: each engine in a chunk of its own. "Can this engine open a scene alone" is whether the file is there |
| Bundles | the ones Node runs (`layout-lint`, `anim`, `retention`, `vite`, `kit`) are built by one script into `crates/engine/bundles/` and stay in git, so `cargo build` needs no Node. A test builds them and compares: today's comment promises that test and there is none; `anim-tool.js` is out of date |
| Biome, CI, Taskfile | paths only. A demo in `engines/` is linted like our own code (`engines/three/demo` passes); Prairie Panic isn't today, so it is put in order when it moves |

## 3. The contract

### Facts: `engine.json`

```json
{
  "id": "phaser", "label": "Phaser", "dimensions": ["2d"],
  "packages": ["phaser"], "files": [],
  "code": ["ts", "tsx", "js", "jsx"], "skip": [], "unit": "px",
  "tuning": "src/tuning",
  "build": { "cmd": "npm run build", "out": "dist" },
  "copies": 2,
  "can": ["pause", "step", "speed", "scenario", "action", "config", "watch", "capture", "record", "tree", "pick", "props", "edit", "content"]
}
```

| Field | Who reads it |
|---|---|
| `id`, `label` | everything that names the engine |
| `dimensions` | the list when a game is started |
| `packages`, `files` | `daichi init` and "an engine was just installed": which engine is this folder? The answer is written in `project.json` once. `files` takes patterns (`*.uproject`) |
| `code`, `skip` | the index, the watcher and the content finder: which files are code, which folders the engine fills by itself |
| `unit` | `daichi show`, the snap steps, field labels |
| `tuning` | where a new numbers file goes |
| `run` | only for an engine with its own page server: the command and port written in `project.json` when the engine is set up |
| `build` | making a release: the command, and the folder it fills |
| `copies` | `1`: no hidden second copy, no several screens at once |
| `can` | the app shows only these buttons. Every engine says its own list; there is no `all` |

What a folder shows by itself isn't said again: a `stage.ts`, a `loader/`, a `characters.ts`, a `code.json` is there or not.

### Facts about code: `code.json`

Only for engines whose objects are made by TypeScript or JavaScript calls and whose values Daichi can write back. It says which calls make an object
(`add.*`, `make.*`, `new X(scene, …)`), each property's place in them (argument, config key, setter, assignment), which calls load a picture or sound, and what defines a
scene. `crates/index/src/sites.rs` is 90 % a general machine for "find this call, change this value"; the Phaser words in it, and the property table
(`schemas/phaser-props.schema.json`, written by a test that no longer exists), become this file. No `code.json`: no hand edits in code and no warnings about it.

### Hooks: `link/index.ts`

```ts
import { join } from "@daichi/kit";

const daichi = join({ id: "phaser", version });      // at page load, before the game is there
daichi.ready(hooks);                                 // when the game is up; again when the game makes a new one
```

Every hook is optional. A missing one means "can't".

| Hook | Gives |
|---|---|
| `canvas()`, `draw()`, `picture()` | pictures and clips; `draw` draws the same moment again while time stands still |
| `game`, `busy()`, `point(thing)` | what Scenarios and Actions get, when the game has settled, where to tap |
| `tree()`, `rects(only?)`, `pick(x, y)` | the list, outlines, clicking |
| `props(id)`, `set(id, key, value)` | its values as fields (`{ key, label, kind, value, min?, max?, options?, unit?, code? … }`), and changing one |
| `axes()` | 2 or 3: X, Y or X, Y, Z. Asked, because one game can have both |
| `content` | for games with the engine's loader: take changed files, play a moment, show a screen's sample state |
| `editor(host)` | Scene view: handles and dragging in the engine's own picture |
| `capture` | small extras for clips: hide the UI, follow the hero, the game's sound |
| `pause`, `step`, `speed` | only for an engine whose time isn't the page's |
| `scenarios`, `scenario()`, `action()`, `config()` | only for an engine that isn't JavaScript |

Everything else is the kit's: joining and joining again, the console and crashes, frames per second, time, opening on a Scenario, Actions, live configs, takes, clips,
finding what changed before sending it.

### One link for all: what it takes, and what I recommend

Today there are four files: `link/client.ts` (129 lines) with `phaser/devlink.ts` (663), and `link/client.three.ts` (172) with `three/devlink.ts` (487). The two
devlinks are the same skeleton written twice: hello, console, scenarios, actions, status, the "did it change?" loops, capture, one picture per Scenario. They differ in
about ten places, and those are the hooks above.

**Recommendation: merge them completely into the kit. Phaser and Three.js become hooks, like every other engine.** What was looked at:

| | |
|---|---|
| **Time** | Phaser is paused with `game.pause()`, Three.js by holding the page's frames, the trial's kit by holding the page's whole clock. Take the last for all: it also repairs slow motion, which today misses a Phaser game's own `update(time, delta)` and physics, and does nothing at all in a Three.js game with its own loop |
| **Standing still while editing** | not the same thing as pause: Phaser's handles are drawn by Phaser itself, so its loop must run while the scenes stand still. That belongs to `editor`, not to the clock |
| **The editor** | not merged. Phaser's (1,688 lines) and Three.js's (314) draw inside two different engines. They share the interface and the messages, no more |
| **The trial's kit** (606 lines) | right in shape, not finished: `ready` can't be called again; `<audio>`, CSS animations and timers in order are missing from its clock; inputs aren't filled in; it says "took it" when nothing changed. Written again in `kit/`, with it as the example |

### How each side reaches an engine

| Side | How |
|---|---|
| **Rust** | `EnginePack::load(root, id)` in `crates/project/src/engine.rs`: the game's `.daichi/engine/`, else the built-in folder, else an empty one that carries only the id. Kept on `Project`; everybody asks that |
| **The game's page** | the Vite plugin gives the page one script: the game's side, else its own pack's `link`, else the built-in engine's `link/index.ts`. No engine said: no link |
| **The app** | the facts come with the project from the daemon (`project.engine`), used through one hook, `useCan("pick")`. The stage page finds `engines/*/stage.ts` |
| **Agents** | `guide.md` is the skill `daichi-engine`; the other files in `guide/` are added to the shared skill with that name |

### Two changes in `project.json`

- `"engine"`: any id, or left out while nobody has chosen one. `"other"` is gone.
- `"run": { "client": { "vite": "." } }`: this game is on Vite, in this folder, and Daichi starts Vite itself with its plugin. Today Daichi reads the text of
  npm scripts to find out, and gives up on many: the demo loads the plugin by hand in its own `vite.config.ts` because of it, and a game in a subfolder never finds its
  Scenarios. Any other game says `"cmd"`, as now. Paths the page reports are always from the game's root.

## 4. The phases

After each one: `npm run lint && npm run typecheck && npm test`, and `npm run test:engines` gives the same answers, except for faults the phase repairs on
purpose (then the new answers are written, and the report says which changed). The pictures are compared with the baseline.

| | Phase | Size | Needs |
|---|---|---|---|
| 0 | The safety net and this plan | done | |
| 1 | [A plain game can do everything](#phase-1-a-plain-game-can-do-everything) | done | 0 |
| 2 | [The old way leaves](#phase-2-the-old-way-leaves) | done | 1 |
| **3** | [The folders](#phase-3-the-folders) | L | 2 |
| **4** | [Rust knows no engine](#phase-4-rust-knows-no-engine) | L | 3 |
| **5** | [One link](#phase-5-one-link) | L | 3 (4 for facts) |
| **6** | [The app knows no engine](#phase-6-the-app-knows-no-engine) | L | 4, 5 |
| **7** | [Bring your own engine](#phase-7-bring-your-own-engine) | L | 5, 6 |
| **8** | [Teach it, and use a pack again](#phase-8-teach-it-and-use-a-pack-again) | M | 7 |
| **9** | [The shared texts](#phase-9-the-shared-texts) | M | 7 |
| 10–16 | [The engines](#the-engines), one phase each | | 9 |

After 6, Daichi is refactored and does what it does today. 7 and 8 are the new thing. Passing packs on by a link ([phases.md](phases.md), phase 6) comes after the first
engines and isn't in this list.

---

### Phase 0. The safety net and this plan

Done. `npm run test:engines` starts its own Daichi, plays four games through the link and in the real app, and writes what they answered; how to use it is in
[DEVELOPING.md](../../DEVELOPING.md#test-the-engines).

| Game | Is |
|---|---|
| `phaser/demo` | Prairie Panic: content files, a rigged hero, moments, configs, screens, nine Scenarios |
| `phaser/plain` | a small game made by code alone, one object for each way Phaser code makes things: hand edits in code |
| `phaser/subfolder` | the same game with its `package.json` in `client/` |
| `three/demo` | Glimmer Lagoon, new: everything a Three.js game can use of Daichi |

Answers are in `engines/<id>/test/*.answers.json`. Pictures of today's code, and a copy of its answers that no `--write` changes, are in `.experiments/refactor/baseline/` (not in git); compare with
`npm run test:engines -- --pictures .experiments/refactor/baseline/pictures`. New tests pin the Vite
plugin (`runtime/src/vite/link.test.ts`) and the ways an object is made in code (`crates/index/tests/sites.rs`).

---

### Phase 1. A plain game can do everything

Done. Finished features worked only in games on `@daichi/runtime`; nothing a user or an agent can do needs that way any more. What a game changes by hand is in
[moving-a-game.md](moving-a-game.md).

**What only worked the old way, and what becomes of it** (checked against the code, so longer than the five the first plan had):

| Feature | In a plain game |
|---|---|
| Economy and curves, catalog | the game's own files, played by a part it owns: `daichi content add economy`, `catalog` |
| Retention marks, split tests, playtest builds, replays of players who left | the part `retention`. What Daichi knows about the players (steps, levels, player types, sets) is Daichi's: `.daichi/retention/` |
| Sound events and buses | the part `sound`, one player on Web Audio for every engine |
| 2D characters in Three.js, and characters placed in content files | the part `characters`, for both engines. Once the game imports it, content that names a character loads and plays it by itself |
| The knobs for the whole game's feel (`feel/profile.json`) | the game's own file; its loader reads it |
| Bot runs (`retention.driver` in game code) | a level's Scenario says what a bot can do there (`export const bot`), so game code has no driver |
| A move's `moment` and `sound` beats | the game's loader plays them, in dev and in the release (until now only Daichi's link heard them) |
| The check for actors that nest in a loop, sizes of characters in the build report, billing in Android builds, "what's in the game" for a reskin | they look at the game's own files |
| `ops/<id>.json` with a schema as a form | not carried: a `<id>.tuning.json` is that form, with names, ranges and presets |
| `ui/flows.json` | not carried: nothing shows or reads it but the search |
| `assets.json` (other names for files) | not carried: a file's path is its name |
| Sprite-sheet and 3D characters as `<id>.character.json` | not carried: the game loads its own sheet or model, as Daichi already says |
| `daichi.boot.ts` | not carried: the kit names its font files, and that is what it was for |
| A release without the pictures that are in a sprite sheet (`dropPacked` in the old Vite plugin) | not carried: the game builds itself, and its whole `public/` ships. Content still draws a picture from a sheet the game loaded |

**The game's own files**, by name in any folder of its source, like `kit/`: `economy/{currencies,sources,sinks,unlocks,tuning}.json`, `economy/<table>.csv`,
`economy/curves/<id>.csv`, `catalog/monetization.json`, `audio/{events,buses}.json`, `feel/profile.json`, `split-tests.json`. Never in `docs/`: the tables there are the plan's. The first
one goes beside the game's content loader (`src/<folder>/`, `client/src/<folder>/`). The daemon
says where a file is or goes; the app no longer puts `config.content` in front of a name for them.

**An image path in a content file means one thing: from the folder the game is served from** (`public/`). `assets.images` in `project.json` is only where new pictures go.
So the stage, the link, the kit's pictures and a picture that changed while the game runs stop putting it in front. `content_files::served` says which folder that is (`client/public/` for a game whose page is in `client/`).

- **Builds, the player** (`runtime/src/`): the entries `economy.ts`, `catalog.ts`, `retention.ts`, `sound.ts`, `characters.three.ts`; `core/dev.ts` (files that stay current while the game
  runs, one warning, how a thing tells the page it is there) and `core/parts.ts` (the link's side of it, never copied). `core/retention.ts` keeps the marks only; recording a player (hidden
  tabs, errors, replays, sending) is `core/playtest.ts`, in a release only when the build is a playtest (`VITE_PLAYTEST_URL`; a build target's `collect` sets it). A loader is told who plays a
  sound (Phaser `content.sounds(fn)`, Three.js `attach({ sound })`), gets `preset(config, name)`, and hears `content:play`, so a moment tried in Daichi is played by the game's own loader with
  the game's own sound.
- **Builds, Rust**: `PARTS` in `loader.rs`, `daichi content add <part>` (a game has the parts whose file is in its `content-loader.json`); the new names in `classify_owned`;
  `content_files::{place, places, served}` and `content.places`, which say where a file is or goes and where pictures are named from.
- **Deletes**: typed ids of the economy (`idsDeclaration`, `DaichiIds`; the rest of `runtime/typed` goes in phase 2), retention and playtest in `DaichiRuntime` and `vite/index.ts`, `retention/` and `feel/reference.json` in the content folder
  (the last is `.daichi/reference/<source>/feel.json` now), `assets` in the link's page info and in `StageContent`.
- **Repairs** what section 6 had for this phase. The causes: a scene is called `scenes/<id>.scene.json` (`phaser/world.ts`, `three/world.ts`, `phaser/devlink.ts`, `play/link.ts`) instead of the file it is in; two lists of
  content file names in the link that forgot kinds (`link/shared.ts`, `vite/link.ts`) where the player already knows them (`classify`); a path built with `config.content` in front of a name that has one
  (`checks/game.rs`, `daemon/hand.rs`, `news`); undo forgets that an edit wasn't saved (`edits.rs`).
- **Importers**: a mapping's `file` is a path in the game (`src/economy/sources.json`), feel files go where the game's others are.
- **Demos**: Prairie Panic takes `economy` (what the shop costs and what critters drop are its numbers), and gets its hero, critters and queen from its content files. Glimmer Lagoon takes `sound`
  (its game code has a small sound player of its own, which goes).
- **How it is proved**: `tests/engines` drags the ground and the hero of Prairie Panic's `arena`, opens a character placed in a Three.js actor, plays a moment and hears its sound, and in copies of two
  games without any of them (`tests/engines/parts.ts`) adds the parts by the command, clicks "Add a currency" and "Create the catalog", adds a step by hand, reads the marks back in Retention,
  drags a price and the strength of every moment in the running game, measures how loud a sound comes out, and builds the game for players and as a playtest. A picture drawn again shows in the running game. The button that asks an agent to mark steps isn't clicked: it starts a real one. Rust tests for the names,
  the parts and the places; TypeScript tests for the parts.
- **Done when** both demo games use one part each, the UI's "Add a currency", "Create the catalog" and "Mark steps" work in a plain game, Prairie Panic's arena can be seen and edited in
  Scene view, and it no longer needs its own workaround for characters (`arena.ts`).

### Phase 2. The old way leaves

Done. One way into a game: its content files are its own, anywhere in its source, and a content loader it owns opens them. Gone is the game that has `@daichi/runtime` among its packages and keeps a
`.daichi/content/` folder. Deletion, followed to its end: what only chose between two ways goes with the way, and so do names that only meant something beside the other one ("owned", "plain", "legacy").

**One name for a content file** everywhere (daemon, link, app, loader): its path from the game's root with a `/` in front, `/src/ui/shop.screen.json`. That is what a bundler's glob gives, and what games already
use. `classify` says what a file is from its name; `name_of` and `file_at` go from path to name and back. The second form (`ui/shop.layout.json`, read inside a folder the project names) goes.

- **Deletes, Rust**: `ProjectConfig.content`, `ContentPaths`, `classify_content`, `ScanConfig`, `Index.{on_runtime,set_content_dir}`, `legacy_dirs`, `starter_tokens`, `uses_runtime`, the copy of a character
  in the content folder (`shipped_path`, `refresh_shipped`), `daichi runtime`, `ProjectSummary.runtime`, `settings.authoring` and its text, Behaviors (`code.behavior`, `BehaviorDef`), the "dynamic references" list that only such
  games filled, forms for `ops/<id>.json` (`daichi ops check` and `call` stay: a section's own functions). `runtime_pkg.rs` becomes `kit_copy.rs`: the copy of the link a dev server is started with, and the command that starts it.
- **Deletes, content kinds**: `states`, `slices` as a file, `flows`, `character`, `ops`, `ops-schema`, `assets`, `sheets`, and `component`: a part screens share is an actor like any other (`"actor": "coin-badge"`, not `"kit/coin-badge"`). With them their schemas,
  references (`flow:`, `ops:`, `component:`) and the player's lists.
- **Deletes, runtime**: `phaser/{behavior,sound,characters,augment}.ts`, `three/{characters,index,sound}.ts`, `core/{loadRigs,tuning}.ts`, `vite/{index,strip}.ts` (`isLiveWrite` went to `vite/link.ts`), `dom/index.ts`, `stage.ts`,
  `client.d.ts`, `runtime/typed`, generated types (`configDeclaration`, `contentDeclaration`), sheets the player loads by itself. `phaser/{plugin,index}.ts`, `three/game.ts`, `core/runtime.ts` and `index.ts` **shrank** to what Scene view, the
  link and the app stand on: content, screens, actors, scenes, feel and what is on the page. What can be jumped to, run and watched moved from `core/config.ts` to `core/probes.ts`, so a game's loader no longer carries it.
  (`core/strip.ts` isn't the old plugin's: it records the last seconds of a player who left, for `playtest.ts`. It stays.)
- **Deletes, app**: `contentFile` (a file's name and path are `nameOf` and `pathOf`), `isOwnedFile`, the Behavior panel, forms for `ops/`, the authoring setting, "Install the runtime"; `contentFromFiles` takes the files and the served folder, nothing else.
- **Moves** the index of packed pictures to `.daichi/sheets.json`: only Daichi reads it (Art, the check for stale sheets, a build that packs first).
- **Repairs** the loader's warnings that name files a game doesn't have; and moments: `daichi show moment:<id>`, the times of an effect's layers and the moments of a take were noted only by the old player. The loader now says which feel file it
  starts and when each layer plays (`core/dev.ts`, `BUILT_EVENT`), and the link notes them, in both engines. A token's "what this changes" follows actors placed in actors.
  In Phaser, a place built with `content.scene` still fitted the camera after its scene had stopped, so the next turn of the phone threw an error, and a new game's scene had a black tile. The schemas of a screen, actor, scene and effect asked for
  an `id` and a `kind` that the file's name already says, and for a camera written as a node; a file written as the skill shows it now passes `daichi check`. Agents are told to write `engine` and `run.client` in `project.json`: a project made in an
  empty folder says `other` until somebody does.
- **The build check** "Daichi's live link is in the production build" goes: no game imports the link any more, so nothing can put it there. The engines' test still looks for it in each demo's build.
- **What a user or an agent loses, and has instead**:

| Goes | Instead |
|---|---|
| `this.daichi.*` in a Phaser scene, `DaichiGame`, `DaichiThree` in a game | `daichi content add`: a loader the game owns, with parts for economy, catalog, retention, sound and characters |
| Behaviors (`new Bob(dino, { … })` with settings in the inspector) | an ordinary class whose numbers are in a `.tuning.json`; a call's own object is still edited in place |
| "Make it a config" written as `this.daichi.config.use(…)` | the same button, written with the game's own loader |
| Typed ids and configs in `.daichi/types/` | an id the game doesn't have throws and names the closest one; `daichi check` finds it before that |
| `daichi.watch(name, read)` in the game's code, `__daichi.watch` | the same call in a Scenario: `run(game, daichi)`. A game that is only played, without a Scenario, shows no live numbers until `.daichi/game/` (phase 7) |
| A feel file's `moment`, another name code could play it by | the file's own name |
| Live ops' forms for every `ops/<id>.json` | a view with a `form` on a tuning file |
| A sheet packed again shows in the running game | it shows after the page loads again |
| Settings › Project, Authoring | nothing: there is one way |
| `daichi runtime`, `daichi check` "runtime out of date" | Daichi copies its link by itself when it starts the game; `daichi content update` for the loader |

- **Projects** are corrected by hand, with [moving-a-game.md](moving-a-game.md).
- **How it is proved**: the three checks, the engines' test with unchanged answers and pictures, tests that used the old way as a set-up moved to the one way, and an empty folder taken from `daichi init` to a game that plays and shows in Scene view, once with
  Phaser and once with Three.js.
- **Done when** nothing in the repo says `on_runtime`, `uses_runtime`, `.daichi/content` or `file:.daichi/runtime` (except the page for moving a game); the demo and the start-up of an empty folder work.

### Phase 3. The folders

Moving, not changing: the answers and the pictures must be exactly the same.

- **Moves** `runtime/` into `kit/` and `runtime/` as in section 2, Phaser's and Three.js's files into `engines/phaser` and `engines/three` (table in section 5), `demo/prairie-panic` to
  `engines/phaser/demo`. Imports between packages go by name.
- **Builds** `engine.json` with the facts this phase needs (id, label, packages), the embedding in `crates/project`, the plugin's `resolveId`, relative paths written by `daichi content add`, one bundle
  script with its test, `engines/README.md`.
- **Deletes** `ENTRIES` and `EXTRAS` in `loader.rs`, `runtime/schemas/`, the four bundles beside Rust sources, the line in `biome.json` for `design-tool.js`, which nothing builds.
- **Mind** that the owner has edits in `demo/prairie-panic` in the other folder that aren't saved in git yet. They go in before the demo moves.
- **Done when** `git grep -il phaser -- kit runtime` finds nothing, and `daichi content add` in an empty Phaser and Three.js game gives a loader that builds.

### Phase 4. Rust knows no engine

- **Builds** `EnginePack` with every field of section 3; `engine` as text; `run.client.vite`; `code.json` and the scan by it (`sites.rs`, `code.rs`, `skin.rs`, `releases/trace.rs`): tests first
  for every form, then the change. Order that keeps it green: rules as data, the scan, the trace, then the TypeScript half of the property table.
- **Moves** labels, unit, recognition, skip lists, build command, tuning folder out of the crates.
- **Deletes** `enum Engine`, the three copies of `detect_engine`, `script_of`, `dev_command` and `on_port` (reading npm scripts as text), `PHASER_TYPES`, `schemas/phaser-props.schema.json` and
  `gen:props`, the "no code loads this sound" and "no player" warnings for engines that don't say how that is done.
- **Repairs** along the way: Daichi's key leaves the environment of a game's checks and Actions; programs get `BROWSER=none`; a command from an engine's folder can always be given another port;
  `daichi run restart` right after an edit of `project.json` uses the new command.
- **Changes the rule** in `CLAUDE.md` and `CONTRIBUTING.md` to: "Daichi's code names no engine. What it knows about one is in `engines/<id>/`, or in the game's `.daichi/engine/`."
- **Done when** `git grep -iE "phaser|three\.?js" -- crates` finds only tests and `crates/intake` (which studies other people's games), a project with `"engine": "anything"` opens and plays, and the subfolder game finds its Scenarios.

### Phase 5. One link

- **Builds** `kit/`: the clock, `join` and `ready`, everything said again after Daichi restarts, inputs filled in with their defaults (Actions too), a reason when a Scenario fails, speed sent again after a
  reload, `reload` for numbers changed on disk also for games that aren't on Vite, outlines only for what is selected while the game runs, "took it" only when something changed.
- **Moves** the two devlinks and clients into hooks (`engines/*/link/`), Phaser first, one question of the engines' test at a time.
- **Deletes** the four files, messages nobody sends (`safe`, `edit`, `restart-scene`) and answers nobody reads (`applied` in the app).
- **Decides by trying**: the page's clock for Phaser. If the test shows a game that must not be held that way, Phaser keeps its own `pause` and `step` hooks and the report says why.
- **Done when** neither engine folder has code for joining, the console, scenarios, status or capture; slow motion works in all four games; a game joins again by itself after Daichi restarts; a picture can
  be taken while paused.

### Phase 6. The app knows no engine

Two halves; if one agent can't finish both well, the inspector is a phase of its own.

- **Facts and honest waits.** `useCan`; the stage by `import.meta.glob`; `axes` and `unit`; plain words instead of "Starting the game…" and "Loading view…" for ever (a dozen places, section 6); the
  **Pick** button in Play that `LiveInspector` talks about and nobody built; Scene view of a game without scene files shows the game, paused.
- **One inspector.** `props` as fields, from the engine or from `code.json`; `Inspector`, `CodeInspector`, `LiveInspector` and `BehaviorPanel` become one panel that names no engine. X, Y and Z for 3D.
- **Deletes** the Phaser branches in `SharedScene`, `stage/main.ts`, `CodeInspector`; the `phaser` package from `apps/web`; old tab names; code used by nobody.
- **Done when** `git grep -iE "phaser|three" -- apps/web/src` finds only what draws Daichi's own 3D viewer, dragging a thing in a Three.js game keeps its Z, and no button is there that does nothing.

### Phase 7. Bring your own engine

As in [phases.md](phases.md), phase 2, on what now exists.

- **Builds** `.daichi/engine/` and `.daichi/game/` (loaded, watched, read again when changed; it gives live numbers also to a game that is played without a Scenario); `kit.js` and the page server; Scenario and Action files as modules in such a page; `daichi link` (what the running game has
  said; open a hidden copy; send one message); a release for a folder without `package.json`; the skill `daichi-bring-engine` and the job "Set up the engine"; both guides as the skill `daichi-engine`.
- **The test** learns two things: read a value from the live values instead of the page's JavaScript, and say in words that an engine isn't installed.
- **Done when** an agent that has only the guide joins the two games of the trial (Gem Roller, Babylon.js; Dodge the Creeps, Godot), and **the same pack, not a letter changed, works in a second game** of each engine.
  Godot is a free 67 MB download with a 1.35 GB file of templates (or 10 MB read out of it).

### Phase 8. Teach it, and use a pack again

[phases.md](phases.md), phases 3 (the screens that are left) and 4.

- **Builds** the row when a game is started (2D or 3D, then the engine, "Another engine…", "Not sure yet"); "Daichi doesn't know this engine yet" with **Teach it**; Settings › Project with the engine, what works,
  **Change** and **Go back**; `engine.list`; `daichi engine`, `daichi engine use <name or folder>`, `daichi engine back`; packs from the user's other games in the list.
- **Done when** a game in an unknown engine plays one Scenario without a typed command, and a second Babylon.js game started "from Gem Roller" needs only its own `.daichi/game/`.

### Phase 9. The shared texts

- **Moves** what is Phaser's or Three.js's out of 13 texts (test, content, config, play, ui, feel, audio, art, animation, build, economy, monetization, retention) and `make-brief.md` into `engines/*/guide/`,
  the rest in neutral words. Examples word for word.
- **Freezes the kit**: from here hooks are only added.
- **Done when** no text in `sections/` names an engine, and an agent in a Phaser game reads the same examples as before (compare the finished skills).

---

### The engines

Each one is a folder in `engines/` with its facts, link, guide, a small demo game, a test and its answers. **If one needs a change in shared code, that is done first and named in the
report.** All seven plans end with a list "Changes in Daichi": it is out of date; the phases above contain what was right in it.

| Phase | Engine | Size | On this PC, without a licence, purchase or sign-in | Not here |
|---|---|---|---|---|
| **10** | **PixiJS** | M | everything (MIT) | |
| **11** | **Babylon.js** | S–M | everything (Apache-2.0). The trial's Gem Roller is its demo | Babylon Editor projects: need a plan of their own |
| **12** | **PlayCanvas** | M | everything for games made in code (MIT) | projects from its online editor (account) |
| **13** | **Godot 4** | L | nearly everything with GDScript, after the free download. The trial's Dodge the Creeps is its demo (code MIT, pictures CC0, music CC-BY 3.0: needs a credit) | C# (can't run in a page), Windows, macOS, iOS builds |
| **14** | **Cocos 4** | L | most of it. The tool is MIT, from GitHub, 2.2 GB; a beta whose inner files our server would use, so its version is pinned | Creator 3.8 (Windows/Mac and an account) |
| **15** | **Unity 6** | S now, L later | recognising it, its skip folders, a guide, an empty `can`: "not joined yet". No Unity, no Hub, no `dotnet` here, so not even its C# can be compiled | everything else: an account and accepted terms, and seven questions Unity must answer first ([unity.md](unity.md), section 3) |
| **16** | **Unreal 5** | M now, L later | the runner and its page, against a stand-in game: start, crash, restart, picture, clip | the engine, its C++ side, every hook inside a game: somebody must accept Epic's licence. No C++ goes in before someone can compile it |

What is shared and only one of them needs first:

| With | Shared, built once | For |
|---|---|---|
| 10 | the character player **without** a drawing part, with the engine's `characters.ts` beside it; one of our own rigged characters to compare pictures with | PixiJS, later any web engine |
| 13 | where an engine is installed (one setting for each engine and PC); `daichi anim export <id>`: every move as one sheet and one small file; scenes listed from the engine's own files; undo for a file the engine wrote | Godot, then Cocos, Unity, Unreal |

Decided where the plans disagree: numbers are imported directly (`import { values } from "./x.tuning.json"`), no copied loader · the link joins at page load · while a game is paused, clicks and keys don't reach it ·
PixiJS doesn't write values back into code in its first version · Godot exports a copy each time, as in the trial; the hidden editor only comes when scenes are edited, and its debugger isn't used for pause ·
their own `clock`, `hold`, `real` and `web` files aren't written.

## 5. What each file becomes

`rt` = `runtime/src`.

| Today | Becomes | Phase |
|---|---|---|
| `rt/link/client.ts`, `rt/phaser/devlink.ts` | split: the kit, and `engines/phaser/link/` (hooks: tree, rects, props, content, capture) | 3, 5 |
| `rt/link/client.three.ts`, `rt/three/devlink.ts` | split: the kit (its clock is the start of `clock.ts`), and `engines/three/link/` | 3, 5 |
| `rt/link/kit.phaser.ts` | `engines/phaser/link/` (`busy`, `point`) | 3 |
| `rt/link/{kit,scenarios,actions,check,shared}.ts` | `kit/src/`; `kit.ts` is renamed `toolkit.ts` | 3 |
| `rt/core/{link,capture,recorder,take,trace,shot,pageSound}.ts` | `kit/src/`. `link.ts` splits into `messages.ts` and `link.ts`. The seeded random numbers in `take.ts` that moments use go to `rt/content/` | 3, 5 |
| `rt/core/{content,store,config,layout,measure,patch,ids,json,states,lint,actorOverrides,feel*}.ts` | `runtime/src/content/` | 3 |
| `rt/core/probes.ts` (what can be jumped to, run and watched), `rt/core/dev.ts` (what a loader says to the kit) | `kit/src/`; `dev.ts` stays with the loader | 3 |
| `rt/core/props/*` | `code.json` and `engines/phaser/link/props.ts`; `schema.ts` deleted | 4 |
| `rt/core/{economy,catalog,retention,playtest,bot,audio}.ts` | `runtime/src/parts/` | 1, 3 |
| `rt/core/{loadRigs,tuning}.ts`, `rt/client.d.ts`, `rt/stage.ts`, `rt/dom/index.ts` | deleted with the old way | 2 |
| `rt/core/runtime.ts`, `rt/index.ts` | cut down in phase 2 to what the links and the stage use; that goes to the kit | 2, 3 |
| `rt/core/strip.ts` | `runtime/src/parts/`, beside `playtest.ts` (the last seconds before a player left) | 3 |
| `rt/core/rig/*`, `rt/dom/*` | `runtime/src/rig/`, `runtime/src/dom/` | 3 |
| `rt/{anim,lint,retention}/`, `runtime/scripts/` | `runtime/tools/` | 3 |
| `rt/loader.phaser.ts`, `rt/characters.phaser.ts`, `rt/phaser/{loader,world,visuals,ui,feel,assets,gameCharacters,rig,sceneFiles}.ts` | `engines/phaser/loader/` | 3 |
| `rt/phaser/{pick,sites,happened,reloadAssets}.ts` | `engines/phaser/link/` | 3 |
| `rt/phaser/{augment,behavior,sound,characters}.ts` | deleted with the old way | 2 |
| `rt/phaser/{plugin,index}.ts` | cut down in phase 2 to what the link and the stage use; that goes to `engines/phaser/link/` | 2, 3 |
| `rt/editor/phaser.ts` | `engines/phaser/editor/`, in a few files | 3, 6 |
| `apps/web/src/stage/main.ts` | `engines/phaser/stage.ts`; the page keeps what is the same for all | 3, 6 |
| `rt/loader.three.ts`, `rt/three/{loader,world,feel,assets,particles,loop,util}.ts` | `engines/three/loader/` | 3 |
| `rt/three/rig.ts`, `rt/characters.three.ts` | `engines/three/loader/characters.ts` | 1, 3 |
| `rt/three/{editor,stage,happened}.ts` | `engines/three/editor/`, `stage.ts`, `link/` | 3 |
| `rt/three/{index,sound,characters}.ts` | deleted with the old way | 2 |
| `rt/three/game.ts` | cut down in phase 2 to what the link and the stage use; that goes to `engines/three/link/` | 2, 3 |
| `rt/vite/link.ts` | `kit/src/vite.ts`; `engineOf` and `clientFile` deleted | 3, 4 |
| `rt/vite/{index,strip}.ts` | deleted; `isLiveWrite` goes to `kit/src/vite.ts` | 2 |
| `crates/engine/src/kit_copy.rs` | writes `.daichi/local/kit/`, nothing else | 4 |
| `crates/engine/src/loader.rs` | stays; reads the engine's `loader/` and the parts from the folders | 1, 3 |
| `crates/engine/src/{link-vite,anim-tool,retention-tool}.js`, `checks/layout-lint.js` | `crates/engine/bundles/` | 3 |
| `crates/project/src/config.rs` (`Engine`), `init.rs` (`detect_engine`) | `crates/project/src/engine.rs` | 4 |
| `crates/index/src/{sites,code,skin}.rs` | stay; the Phaser words go to `engines/phaser/code.json` | 4 |
| `crates/engine/src/releases/trace.rs` | stays; reads `code.json` | 4 |
| `crates/engine/src/{sheets,settings,scenarios,content_files,stage}.rs`, `show/mod.rs`, `game_rig.rs`, `prompts/brief.rs`, `crates/build/src/builder/web.rs`, `crates/cli/src/{main,rig,tools}.rs` | stay; ask `EnginePack` | 4 |
| `crates/core/src/daemon/{link,project,procs,code,recipes}.rs` | stay; skip list, port, recognition from `EnginePack` | 4, 5 |
| `crates/intake/src/app/web.rs`, `sources.rs`, `systems.rs` | **stay as they are.** They look at *other people's* games for a study, where the engine's name is a finding, not a way of working | |
| `apps/web`: `SharedScene`, `CodeInspector`, `Inspector`, `LiveInspector`, `Welcome`, `settings/Project`, `game/start/model` | no engine named; one inspector | 6 |
| `apps/web/src/areas/studio/editor/*` (video effects through Phaser's filters), `characters/Viewer3D.tsx` | **stay.** Daichi's own video editor and 3D viewer draw with an engine; it says nothing about the game | |
| `sections/**` | neutral words; the engine's part in `engines/*/guide/` | 9 |
| `schemas/phaser-props.schema.json` (two copies), `runtime/schemas/` | deleted | 3, 4 |
| `demo/prairie-panic` | `engines/phaser/demo` | 3 |

## 6. Broken today

Recorded in the baseline as it is, or read in the code (r). Not repaired in phase 0.

| What | Phase |
|---|---|
| A game in a subfolder: its Scenarios and Actions can't be opened, though the list shows them; Scene view says "Loading view…" for ever. `daichi content add` looks for the engine in the project's own `package.json` and gives up, and the page names content files from its own folder (`/src/…`) where Daichi names them from the project's (`/client/src/…`), so an edit doesn't reach the running game (r) | 4 |
| Actions run without inputs don't get their defaults ("Score: NaN") | 5 |
| A picture while a Phaser game is paused: "couldn't read the canvas" | 5 |
| Slow motion doesn't reach a Phaser game's `update(time, delta)` or physics (r), and does nothing in a Three.js game with its own loop | 5 |
| Three.js: an edit isn't drawn and outlines are old while the game is held; picking a Scenario while paused takes about 9 s and loses the pause | 5 |
| Three.js: Scene view takes clicks and drags on actors only. On a screen, or in a Scenario, nothing can be selected in the picture | 5 |
| Three.js: a take doesn't note a moment that was only previewed, so a replay can't compare it | 5 |
| Three.js: "restart scene" loads the page again, so the game leaves its Scenario; the app is never told whether a changed value was taken (r) | 5 |
| Nothing is said again after Daichi restarts, so the game looks joined and shows nothing (r) | 5 |
| A Scenario that fails, or doesn't load: Scene view says "Loading view…" for ever, and nothing says why | 5, 6 |
| Dragging a thing whose code Daichi can't edit moves it on screen, writes nothing, and Reset doesn't put it back | 6 |
| **After a scene starts over, the list keeps the old objects** of a game made by code: it is only sent again when a line of code makes something for the first time. A click selects a thing the list doesn't have, so the Inspector stays empty (`phaser/devlink.ts`, `onSiteResolved`). What the same line makes later (enemies, bullets) goes missing the same way (r) | 5 |
| After that, the Inspector counts the old objects too: "#2 of 2. One line of code makes 2 of these" for a single one (`phaser/sites.ts`, `count`) | 5 |
| 3D: position shows 0, 0; typing X drops Y and Z; the snap of 8 pixels is 8 metres; `daichi show` can't see the camera's distance (r) | 6 |
| "Starting the game…" for ever for a game that isn't linked, and other endless waits: `SharedGame`, `RunState`, `SharedScene`, `DevicesView`, `GameView`, `LiveGame`, `Capture` (r) | 6 |
| Buttons and texts for things nobody built: "Turn on Pick" (r) | 6 |
| `"engine": "godot"` makes a project unopenable and empties the list of recent games | 4 |
| An unknown engine gets the Phaser link | 4 |
| A click in Scene view takes the smallest box under the pointer, not what is seen there: the dirt of Prairie Panic's arena gives the sky behind it (`phaser/pick.ts`, `pickAll`) | 6 |
| Three.js has no scene files, and the texts don't say so; nor what a Scenario's `run` gets there, nor that `run`'s toolkit has no types a game can import | 9 |
| `daichi check` says a sound layer of a moment is "never defined" in every engine but Phaser; "no code loads this" for sounds and pictures likewise | 4 |
| The first argument of `add.arc` after the radius is taken for a colour; any `super("X")` counts as a scene; `make.image({ key })` isn't recorded (r) | 4 |
| Checks and Actions of a game get Daichi's key in `DAICHI_TOKEN` (r) | 4 |
| `daichi run restart` right after `project.json` changed runs the old command | 4 |
| Scene view doesn't mute a game's own sound (r) | 5 |
| `daichi content update` takes away a loader file that a file the game changed itself still imports; it names both, and the game doesn't start until somebody mends the import | 3 |
| Texts tell agents to use `daichi show scenario:<id>`, which is refused | 9 |

## 7. Questions for the owner

| | Question | Recommendation |
|---|---|---|
| 1 | Games on the oldest way (`@daichi/runtime` in their `package.json`) show nothing in Play until they are changed by hand. Is there one that matters? | [moving-a-game.md](moving-a-game.md) says how to change it, step by step |
| 2 | May Daichi fetch Godot (67 MB, free) by itself after one click? | yes, before phase 13 |
| 3 | Unity: write to them with the seven questions, or leave it at "Daichi knows this is Unity, and can't join it yet"? | write to them; until they answer, only phase 15's small part |
| 4 | Unreal: is there somebody who will read and accept Epic's licence on one PC? | not needed now; phase 16 stops at the stand-in |
| 5 | Cocos needs a 2.2 GB tool: should Daichi install it, or say how? | say how |
| 6 | Do people come to Daichi with games from PlayCanvas's online editor? | assume no |
