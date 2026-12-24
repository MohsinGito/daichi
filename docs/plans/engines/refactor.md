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
  README.md                   the shape of a folder, which way imports go, how to add one
  phaser/
    engine.json               the facts: name, how to recognise it, unit, how it starts and builds, what it can
    code.json                 how code makes this engine's objects, so a drag can be written back into it
    package.json              @daichi/engine-phaser: its own packages, typecheck and tests
    link/                     while Daichi has the game open: where things are in the running game
      index.ts                finds the game and joins it
    editor/                   Scene view: handles, dragging, what an edit writes
    stage.ts                  Scene view of one scene, actor or screen in Daichi's own page, without the game
    loader/                   becomes the game's own code (`daichi content add`)
      index.ts                `content`: scenes, actors, screens, moments, configs
      characters.ts           `characters`: Daichi's 2D characters
    guide/                    what agents read (phase 9)
    demo/                     a small finished game
    test/                     games the engines' test plays, and what they answered
  three/  pixi/  babylon/  …  the same shape. A part an engine doesn't have is simply not there

kit/                          @daichi/kit: runs in a game's page while Daichi has it open. Never in a release
  src/
    messages.ts               what the page and Daichi say to each other, and what a page was opened to show
    link.ts  console.ts       the connection; the game's console and errors
    page.ts                   what Daichi knows of the page: its content files, what can be jumped to
    files.ts                  finds the game's Scenarios, Actions and content files
    scenarios.ts  actions.ts  toolkit.ts  probes.ts  bot.ts  check.ts
    capture.ts  recorder.ts  pageSound.ts  shot.ts  take.ts  trace.ts
    parts.ts                  the parts of the game's own loader that the page has
    stage.ts                  what the app hands an engine's `stage.ts`
    vite.ts                   the Vite plugin that puts all this in the page
    index.ts  hooks.ts  clock.ts      join(), the contract with an engine, the page's time (phase 5)
    bundle.ts  serve.ts       the same for a page that isn't on Vite (`kit.js`), and a small page server (phase 7)

runtime/                      @daichi/runtime: what a game ships. Names no engine, knows nothing of the kit
  src/
    content/                  content files and what they mean: layout, configs, moments, patches
    rig/                      the 2D character player
    dom/                      screens as HTML, for engines that draw only the world
    parts/                    economy, catalog, sound, retention: a folder each, added one by one
  tools/                      what Daichi itself does with the same code. Never in a game
    anim/                     makes, checks and renders characters (the Characters area and `daichi anim`)
    lint/  retention/         the layout check; what the marks say about players
    demo-pack/                makes a demo character from a Spine export, by hand

crates/   apps/   sections/   as today, naming no engine
  crates/engine/bundles/      the programs Node runs, built by `npm run gen:bundles` from kit/ and runtime/tools/
schemas/                      once
tests/engines/                plays every test game through the real Daichi and compares the answers
```

The names answer one question each: **kit** talks to Daichi and never ships; **runtime** ships and never talks to Daichi; **engines** is the only place
that knows an engine. Imports go one way:

| | may use | never |
|---|---|---|
| `runtime/src` | itself | `runtime/tools`, the kit, an engine |
| `runtime/tools` | `runtime/src` | the kit, an engine |
| `kit` | `runtime/src` | an engine |
| `engines/<id>/loader` | `runtime/src` | the kit, the rest of its own folder: it is copied into games |
| `engines/<id>/{link,editor,stage.ts}` | its `loader`, the kit, `runtime/src` | another engine |

**In a game**

```
.daichi/engine/               an engine pack of the game's own: the same shape as engines/<id>/. It wins over a built-in one
.daichi/game/                 this game's side of it: hands the running game to the pack, live values, this game's guide
.daichi/local/kit/            Daichi's copy of kit/, runtime/ and the game's engine (as engine/), with the Vite plugin and config. Not in git
src/content-loader/           the engine's loader/ and what it uses of runtime/. The game's own code from then on
  index.ts  characters.ts  economy.ts  …      what the game imports: one file for each thing it added
  phaser/  content/  rig/  dom/  parts/       what those are made of: the engine's side, and folders named as in runtime/
```

### Does `engines/` at the top fit the tools?

Yes. What it takes:

| Tool | What it takes |
|---|---|
| npm workspaces | `"workspaces": ["apps/*", "kit", "runtime", "engines/*"]`. npm skips folders without a `package.json` (Godot needs none). A demo inside has its own `package.json` and lock file and isn't part of the workspace [tried with `engines/three/demo`] |
| TypeScript | packages import each other by name (`@daichi/kit`, `@daichi/runtime/content/layout`), through `exports`. Each has its own `tsconfig.json`; `npm run typecheck` runs them all |
| Rust | `crates/project/build.rs` puts `kit/src`, `runtime/src` and every `engines/*/` in the program (without `demo/`, `test/`, `*.test.ts`), by their path in the repo. **No list to add a line to** |
| Games on Vite | names don't resolve in a game, so the plugin resolves `@daichi/kit/…` and `@daichi/runtime/…` to the copy in `.daichi/local/kit/`: one `resolveId`, also for a game's own pack |
| `daichi content add` | follows the imports as today, and writes each as a relative path between the files' places in the game, so the copied code depends on nothing |
| The app's stage page | `import.meta.glob("../../../engines/*/stage.ts")`: each engine in a chunk of its own. "Can this engine open a scene alone" is whether the file is there |
| Bundles | the ones Node runs (`layout-lint`, `anim`, `retention`, `vite`, later `kit`) are built by one script, `scripts/bundles.mts` (`npm run gen:bundles`), into `crates/engine/bundles/` and stay in git, so `cargo build` needs no Node. `npm test` builds them again and compares |
| Biome, CI, Taskfile | paths only. A demo in `engines/` is linted like our own code (`engines/three/demo` passes). Prairie Panic isn't: putting it in order would touch files the owner is changing, so it waits until their edits are in |

## 3. The contract

### Facts: `engine.json`

```json
{
  "id": "godot", "label": "Godot", "dimensions": ["2d", "3d"],
  "files": ["project.godot"], "code": ["gd"], "skip": [".godot"], "unit": "px",
  "tuning": "tuning",
  "run": { "cmd": "daichi-godot --port $PORT", "port": 8060 },
  "build": { "cmd": "godot --headless --export-release Web", "out": "build/web" },
  "copies": 1,
  "can": ["pause", "scenario", "action", "config", "capture", "tree", "pick"]
}
```

Only `id` and `label` must be there.

| Field | Who reads it |
|---|---|
| `id`, `label` | everything that names the engine |
| `dimensions` | the list when a game is started |
| `packages`, `files` | "which engine is this folder?", asked until `project.json` names one. `packages`: npm. `files` are paths in the game's folder and take a `*` (`*.uproject`) |
| `code` | endings that are this engine's code, besides TypeScript and JavaScript, which always are |
| `skip` | folders the engine fills by itself: not indexed, watched, searched or copied, besides the ones no game keeps its files in (`node_modules`, `dist`…) |
| `unit` | what a distance is counted in: `daichi show`, the snap steps, field labels. "units" when it isn't said |
| `tuning` | where the first numbers file goes. Left out: `tuning/` in the game's source |
| `run` | only for an engine with its own page server: what `run.client` in `project.json` becomes when the engine is recognised |
| `build` | making a release when that isn't the `build` script of `package.json`: the command, and the folder it fills |
| `copies` | `1`: no hidden second copy, no several screens at once |
| `can` | the app shows only these buttons. Every engine says its own list; there is no `all` |

What a folder shows by itself isn't said again: a `stage.ts`, a `loader/`, a `characters.ts`, a `code.json` is there or not.

### Facts about code: `code.json`

Only for engines whose objects are made by TypeScript or JavaScript calls. It says how that code is written, in lines of that code, with names where the values are:

```json
{
  "make": ["add.image|sprite(x, y, texture, frame)", "add.text(x, y, text, { fontSize, color })", "make.*({ x, y, key: texture })", "add.existing(made)"],
  "set": [".setX(x)", ".setScale(scaleX, scaleY = scaleX)", ".x = x"],
  "chains": true,
  "loads": ["load.image(texture)", "load.pack(_)", "new Scene({ key: scene })"],
  "uses": ["scene.start(scene)"]
}
```

[engines/README.md](../../../engines/README.md) explains it. It is enough for the others too: PixiJS writes `new Sprite(texture)`, `Sprite.from(texture)`, `new Text({ text, style: { fontSize } })`,
`addChild(made)`, `.position.set(x, y = x)`, `.x = x`; Three.js `new Mesh(_, _)`, `add(made)`, `.position.set(x, y, z)`, `.position.x = x`. No `code.json`: no hand edits in code and no
warnings about it.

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
| **Rust** | `EnginePack::load(root, id)` in `crates/project/src/engine.rs`: the game's `.daichi/engine/` (phase 7), else the built-in folder, else an empty one that carries only the id. Kept on `Project`; everybody asks that |
| **The game's page** | the Vite plugin gives the page one script: the game's side, else its own pack's `link`, else the built-in engine's `link/index.ts`. No engine said: no link |
| **The app** | the facts come with the project from the daemon (`project.engine`), used through one hook, `useCan("pick")`. The stage page finds `engines/*/stage.ts` |
| **Agents** | `guide.md` is the skill `daichi-engine`; the other files in `guide/` are added to the shared skill with that name |

### Two changes in `project.json`

- `"engine"`: any id, or left out while nobody has chosen one. `"other"` is gone.
- `"run": { "client": { "vite": ".", "port": 5173 } }`: this game's page is on Vite, in this folder, and Daichi starts Vite itself with its plugin. Before, Daichi read the text of npm scripts to find out, and gave
  up on many: the demo loaded the plugin by hand in its own `vite.config.ts` because of it, and a game in a subfolder never found its Scenarios. Any other game says `"cmd"`, with `"cwd"` when it runs in a
  folder of its own. Paths Daichi hears from a page are always from the game's root.

## 4. The phases

After each one: `npm run lint && npm run typecheck && npm test`, and `npm run test:engines` gives the same answers, except for faults the phase repairs on
purpose (then the new answers are written, and the report says which changed). The pictures are compared with the baseline.

| | Phase | Size | Needs |
|---|---|---|---|
| 0 | The safety net and this plan | done | |
| 1 | [A plain game can do everything](#phase-1-a-plain-game-can-do-everything) | done | 0 |
| 2 | [The old way leaves](#phase-2-the-old-way-leaves) | done | 1 |
| 3 | [The folders](#phase-3-the-folders) | done | 2 |
| 4 | [Rust knows no engine](#phase-4-rust-knows-no-engine) | done | 3 |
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

Done. Moving, not changing: the answers and the pictures stay the same, except for paths that are answers themselves. How a folder looks and which way imports go is in
[engines/README.md](../../../engines/README.md).

- **Moves** (section 2, and file by file in section 5): `runtime/` becomes `kit/` and `runtime/`; Phaser's and Three.js's files go to `engines/phaser` and `engines/three`; `demo/prairie-panic` to
  `engines/phaser/demo`. Between packages imports go by name (`@daichi/runtime/content/layout`), inside one by path.
- **Splits** what sat across two of them: `core/link.ts` (messages, connection, console), the app's stage page (the page stays, Phaser's drawing is `engines/phaser/stage.ts`, found by `import.meta.glob`), and
  `core/rig/`: 17 files play a character and ship, 20 make, check and render one and never do.
- **Builds** `engine.json` with the facts this phase needs (id, label, packages) and `EnginePack` in `crates/project`, which reads them: the one place that knows which packages mean which engine. The embedding
  in `crates/project/build.rs`, the plugin's `resolveId`, relative paths written by `daichi content add`, one bundle script that `npm test` checks, `engines/README.md`.
- **The copy in a game** is `.daichi/local/kit/` (was `.daichi/local/link/`), with only the game's own engine in it. Daichi says which one that is when it writes the copy; the plugin no longer reads `package.json`.
- **The loader in a game**: what the game imports stays at the top (`index.ts`, `characters.ts`, `economy.ts`…), so no import in a game's own code changes. Inside, `core/` becomes `content/`, `rig/` and `parts/`.
- **Repairs** `daichi content update`: a loader file that a file the game changed still imports stays until that import is gone.
- **Deletes** `ENTRIES` in `loader.rs` and the engine in `PARTS`, `runtime/schemas/` and its script, the four bundles beside Rust sources, the line in `biome.json` for `design-tool.js`, which nothing builds, and `core/props/schema.ts` with
  `gen:props`, which nothing could run any more.
- **Mind** that the owner has edits in `demo/prairie-panic` in the other folder that aren't saved in git yet. The files move unchanged, so git carries those edits over.
- **Looked at and left**: the kit as one file (`theme.json`, which Glimmer Lagoon has) beside a `kit/` folder, and an actor placed without `override` (both demos do it, `runtime/src/content/actorOverrides.ts`). Both are forms
  games use today, not leftovers.
- **How it is proved**: every import between the folders read against the table of section 2; the four test games answer the same (only things that move by themselves are 1 or 2 px off, as between any two runs); an empty
  Phaser and an empty Three.js game with all five parts build, join, open a Scenario, and play from their own build; the app packed for Linux.
- **Done when** `git grep -il phaser -- kit runtime` finds nothing, the table of imports in section 2 holds, and `daichi content add` in an empty Phaser and Three.js game gives a loader that builds and plays.

### Phase 4. Rust knows no engine

Done, in two halves, one after the other: **the facts**, then **the code scan**. Each was proved before the next began.

**The facts**

- `EnginePack` (`crates/project/src/engine.rs`) has every field of section 3 and is made from "the files of one folder": a function that gives a file's text by name. For a built-in engine that is
  `engines/<id>/` in the program. Phase 7 adds the game's `.daichi/engine/` as one more place: `EnginePack::load(id)` becomes `load(root, id)`, and nothing else changes. An id nobody knows is a pack with only that name.
- `Project` carries its pack (`project.engine()`); everybody asks that. `project.json`'s `engine` is text and may be left out. `other`, `enum Engine` and the copies of "which engine is this" go.
- **Recognition is one function**, `engine::recognise`. It looks in the game's folder and two levels down for a package or a file a pack names, writes `engine` in `project.json`, and
  `run.client` when there is none. It runs only while `project.json` names no engine, at three moments: `daichi init`, opening such a project, and when the watcher sees `package.json` (or a file a pack names)
  change. Once the engine is written, nobody looks again.
- **`run`** has two forms: `{ "vite": "client", "port": 5173 }` (Daichi starts that folder's own Vite, with its link) and `{ "cmd": "…", "cwd": "…", "port": … }`. Neither is worked out from npm scripts.
  Vite is started by a small file in Daichi's copy (`kit/src/serve.ts`), which finds the Vite installed for that folder (also in a parent, as in a monorepo) and adds the plugin. So the game's own `vite.config`,
  with its host, plugins and aliases, stays in charge, and `vite.config.mjs`, `--config`, `node_modules/.bin` on `PATH` and `DAICHI_GAME_VITE_CONFIG` go. A server beside the page is one more entry in `run`.
  A command that says `$PORT` can be given another port; Daichi fills it in itself, so it works on every system.
- **One notion of the page's folder** (`run.client`'s folder): `public/`, the loader's place, `package.json`, the build and its `dist` are looked for there. The guesses (`index.html` above the loader, "one
  folder down" in `code_file`) go. The game's page is the program called `client`; "else the first one" goes in all six places.
- **Names of files**: in a page files are called as Vite serves them (`/src/a.screen.json`), for Daichi they are called from the project (`/client/src/a.screen.json`). The kit translates at one place, where
  messages come in and go out (`kit/src/names.ts`). The plugin says which folder lies between.
- **One skip list** (`EnginePack::skips`): what no game keeps its own files in, plus the engine's `skip`. The index, the watcher, the loader's finder, the bots' fingerprint and a skin's copy use it.
- **Starting a program**: always without `DAICHI_TOKEN` and with `BROWSER=none`; the same for checks, Actions and builds. `project.json` is read again before a start.
- Unit, tuning folder, build command and labels come from the pack. A build uses the target's own command, else the engine's `build`, else the `build` script of the page's `package.json`.

**The code scan**

- `engines/phaser/code.json` holds what the Phaser words in `sites.rs`, `code.rs`, `skin.rs` and the `code` half of the property table said: section 3 has the format. `crates/project/src/code_rules.rs` reads it;
  the index gets it with the project.
- Order: tests for every form against today's code; the rules as data; the scan; the words and names; the trace; then the TypeScript table loses its `code` half. From then on the app and the page send
  only a property's name (`code.site`, `code.edit`, `code.rewrite`, `code-edit`), and Daichi knows where it is written.
- **Deletes** `PHASER_TYPES`, `CodeMap`, `SetterRef`, `phaser_key`, `position_codes`, `schemas/phaser-props.schema.json`.
- `super("Level")` names a scene when the class extends the engine's `Scene`, also by way of a class in another file. So it is settled when every file has been read (`classes` and `supers` in the index).
- "No code loads this" and "never defined" are said only for a kind the engine's `loads` names; "no player" only for an engine whose loader can have one.

**Repairs** on the way: the faults section 6 had for this phase (the subfolder game, an engine nobody knows, "never defined", what was wrongly taken for a colour or a scene, Daichi's key in checks, `daichi run restart`). And a game
of an engine that can do nothing (`can` is empty) is played as soon as its server answers: the app no longer waits for a link that never comes (`RunState.tsx`).

**The rule** in `CLAUDE.md` and `CONTRIBUTING.md` is now: "Daichi's code names no engine. What it knows about one is in `engines/<id>/`, or in the game's `.daichi/engine/`."

**How it is proved**: what `daichi check`, `content list`, `scenario list`, `skin show`, `init` and the brief say of the three games, and every name and reference in the index, before and after; the engines'
test and its pictures; a small web game with an invented engine, opened and played in the app. The scan besides: the old one and the new one side by side on Phaser's own 3,415 examples (16,200 calls that make an object,
three edits of every value).

**Done when** `git grep -iE "phaser|three\.?js" -- crates` finds only tests and `crates/intake` (which studies other people's games), a project with `"engine": "anything"` opens and plays, and the subfolder game finds its Scenarios.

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

`rt` = `runtime/src` as it was before phase 3.

| Was | Is | Phase |
|---|---|---|
| `rt/link/client.ts`, `rt/phaser/devlink.ts` | `engines/phaser/link/{index,devlink}.ts`; phase 5 takes what is the kit's out of them (left: tree, rects, props, content, capture) | 3, 5 |
| `rt/link/client.three.ts`, `rt/three/devlink.ts` | `engines/three/link/{index,devlink}.ts`; the same (its held clock is the start of the kit's `clock.ts`) | 3, 5 |
| `rt/link/kit.phaser.ts` | `engines/phaser/link/toolkit.ts` (`busy`, `point`) | 3 |
| `rt/link/{scenarios,actions,check,bot}.ts`, `kit.ts`, `shared.ts` | `kit/src/` under the same names; `toolkit.ts`, `files.ts` | 3 |
| `rt/core/{capture,recorder,take,trace,shot,pageSound,probes,parts}.ts` | `kit/src/` | 3 |
| `rt/core/link.ts` | `kit/src/{messages,link,console}.ts` | 3, 5 |
| `rt/core/runtime.ts` (`DaichiRuntime`) | `kit/src/page.ts` (`DaichiPage`) | 3, 5 |
| `rt/core/{content,store,config,layout,measure,patch,ids,json,states,lint,actorOverrides,beats,dev,feel*}.ts` | `runtime/src/content/` | 3 |
| `rt/core/props/table.ts` | `engines/phaser/link/props.ts`; phase 4 makes `code.json` of what it says about code. `props/schema.ts` deleted | 3, 4 |
| `rt/{economy,catalog,sound,retention}.ts` with `rt/core/{economy,catalog,sound,audio,retention,splitTests,playtest,strip}.ts` | `runtime/src/parts/<part>/`: `index.ts` is what a game imports | 3 |
| `rt/core/rig/`, `rt/core/rigFiles.ts` | what plays a character: `runtime/src/rig/` (`files.ts`); the rest, with its fixtures: `runtime/tools/anim/` | 3 |
| `rt/dom/ui.ts`, `rt/index.ts` | `runtime/src/dom/ui.ts`, `runtime/src/index.ts` (what the app uses, without the link's messages) | 3 |
| `rt/{anim,lint,retention}/` | `runtime/tools/` | 3 |
| `runtime/scripts/` | `runtime/tools/demo-pack/`; `build-lint.ts` is `scripts/bundles.mts`; `sync-schemas.ts` deleted | 3 |
| `rt/loader.phaser.ts`, `rt/characters.phaser.ts`, `rt/phaser/{loader,world,visuals,ui,feel,assets,gameCharacters,rig}.ts` | `engines/phaser/loader/` (the first two are `index.ts` and `characters.ts`) | 3 |
| `rt/phaser/{plugin,pick,sites,happened,reloadAssets,sceneFiles}.ts` | `engines/phaser/link/` | 3 |
| `rt/editor/phaser.ts` | `engines/phaser/editor/index.ts` | 3 |
| `apps/web/src/stage/main.ts` | the page keeps what is the same for all; Phaser's part is `engines/phaser/stage.ts` | 3 |
| `rt/loader.three.ts`, `rt/characters.three.ts`, `rt/three/{loader,world,feel,assets,particles,loop,util,gameCharacters,rig}.ts` | `engines/three/loader/` (the first two are `index.ts` and `characters.ts`) | 3 |
| `rt/three/{game,stage,happened}.ts` | `engines/three/link/`. Its stage draws over the game's page, so it isn't the `stage.ts` of section 2: Three.js has none yet | 3 |
| `rt/three/editor.ts` | `engines/three/editor/index.ts` | 3 |
| gone in phase 2 | `rt/phaser/{augment,behavior,sound,characters}.ts`, `rt/three/{index,sound,characters}.ts`, `rt/core/{loadRigs,tuning}.ts`, `rt/client.d.ts`, `rt/stage.ts`, `rt/dom/index.ts`, `rt/vite/{index,strip}.ts` | 2 |
| `rt/vite/link.ts` | `kit/src/vite.ts`; `engineOf` and `clientFile` deleted | 3 |
| `crates/engine/src/kit_copy.rs` | writes `.daichi/local/kit/`; how the dev server is started leaves it | 3, 4 |
| `crates/engine/src/loader.rs` | stays; finds the engine's `loader/` and the parts in the folders | 1, 3 |
| `crates/engine/src/{link-vite,anim-tool,retention-tool}.js`, `checks/layout-lint.js` | `crates/engine/bundles/{vite,anim,retention,layout-lint}.js` | 3 |
| `crates/project/src/config.rs` (`Engine`), `init.rs` (`detect_engine`) | `crates/project/src/engine.rs` (`EnginePack`, begun in phase 3) | 4 |
| `crates/index/src/{sites,code,skin}.rs` | stay; the Phaser words go to `engines/phaser/code.json` | 4 |
| `crates/engine/src/releases/trace.rs` | stays; reads `code.json` | 4 |
| `crates/engine/src/{sheets,settings,scenarios,content_files,stage}.rs`, `show/mod.rs`, `game_rig.rs`, `prompts/brief.rs`, `crates/build/src/builder/web.rs`, `crates/cli/src/{main,rig,tools}.rs` | stay; ask `EnginePack` | 4 |
| `crates/core/src/daemon/{link,project,procs,code,recipes}.rs` | stay; skip list, port, recognition from `EnginePack` | 4, 5 |
| `crates/intake/src/app/web.rs`, `sources.rs`, `systems.rs` | **stay as they are.** They look at *other people's* games for a study, where the engine's name is a finding, not a way of working | |
| `apps/web`: `SharedScene`, `CodeInspector`, `Inspector`, `LiveInspector`, `Welcome`, `settings/Project`, `game/start/model` | no engine named; one inspector | 6 |
| `apps/web/src/areas/studio/editor/*` (video effects through Phaser's filters), `characters/Viewer3D.tsx` | **stay.** Daichi's own video editor and 3D viewer draw with an engine; it says nothing about the game | |
| `sections/**` | neutral words; the engine's part in `engines/*/guide/` | 9 |
| `runtime/schemas/`; `schemas/phaser-props.schema.json` | deleted | 3; 4 |
| `demo/prairie-panic` | `engines/phaser/demo` | 3 |

## 6. Broken today

Recorded in the baseline as it is, or read in the code (r). Not repaired in phase 0.

| What | Phase |
|---|---|
| Actions run without inputs don't get their defaults ("Score: NaN") | 5 |
| A picture while a Phaser game is paused: "couldn't read the canvas" | 5 |
| Slow motion doesn't reach a Phaser game's `update(time, delta)` or physics (r), and does nothing in a Three.js game with its own loop | 5 |
| Three.js: an edit isn't drawn and outlines are old while the game is held; picking a Scenario while paused takes about 9 s and loses the pause | 5 |
| Three.js: Scene view takes clicks and drags on actors only. On a screen, or in a Scenario, nothing can be selected in the picture | 5 |
| Three.js: a drag on an actor (`actor:skiff`) sometimes writes nothing: in one run of four it did, in the kept answers it doesn't | 5 |
| Three.js: a take doesn't note a moment that was only previewed, so a replay can't compare it | 5 |
| Three.js: "restart scene" loads the page again, so the game leaves its Scenario; the app is never told whether a changed value was taken (r) | 5 |
| Nothing is said again after Daichi restarts, so the game looks joined and shows nothing (r) | 5 |
| A Scenario that fails, or doesn't load: Scene view says "Loading view…" for ever, and nothing says why | 5, 6 |
| Dragging a thing whose code Daichi can't edit moves it on screen, writes nothing, and Reset doesn't put it back | 6 |
| **After a scene starts over, the list keeps the old objects** of a game made by code: it is only sent again when a line of code makes something for the first time. A click selects a thing the list doesn't have, so the Inspector stays empty (`engines/phaser/link/devlink.ts`, `onSiteResolved`). What the same line makes later (enemies, bullets) goes missing the same way (r) | 5 |
| After that, the Inspector counts the old objects too: "#2 of 2. One line of code makes 2 of these" for a single one (`engines/phaser/link/sites.ts`, `count`) | 5 |
| 3D: position shows 0, 0; typing X drops Y and Z; the snap of 8 pixels is 8 metres; `daichi show` can't see the camera's distance (r) | 6 |
| "Starting the game…" for ever, over the game so it can't be clicked, when an engine Daichi can link has a page without the link (a `cmd` that starts its own Vite); and other endless waits: `SharedGame`, `RunState`, `SharedScene`, `DevicesView`, `GameView`, `LiveGame`, `Capture` (r) | 6 |
| Buttons and texts for things nobody built: "Turn on Pick" (r) | 6 |
| A click in Scene view takes the smallest box under the pointer, not what is seen there: the dirt of Prairie Panic's arena gives the sky behind it (`engines/phaser/link/pick.ts`, `pickAll`) | 6 |
| Three.js has no scene files, and the texts don't say so; nor what a Scenario's `run` gets there, nor that `run`'s toolkit has no types a game can import | 9 |
| Scene view doesn't mute a game's own sound (r) | 5 |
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
