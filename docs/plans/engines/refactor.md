# The engine refactor

24 December 2026. What Daichi becomes, and in which order. **Where [phases.md](phases.md), [pattern.md](pattern.md) or an engine's plan says something
else, this page wins.** Those pages stay useful for the why, and for what was tried. How an agent brings an engine is in
the skill `daichi-bring-engine` ([sections/bring-engine-skill.md](../../../sections/bring-engine-skill.md)). What a game made with an older Daichi must change by hand goes in `moving-a-game.md`, one line each, in the phase that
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
    guide.md, guide/          what agents read
    demo/                     a small finished game
    test/                     games the engines' test plays, and what they answered
  three/  pixi/  babylon/  …  the same shape. A part an engine doesn't have is simply not there

kit/                          @daichi/kit: runs in a game's page while Daichi has it open. Never in a release
  src/
    index.ts  hooks.ts        join(), and the contract with an engine: whoever joins one reads hooks.ts
    head.ts                   the first script in the page, before any library: clock.ts, sound.ts, console.ts
    clock.ts                  the page's time: held, one frame on, slower or faster
    sound.ts  console.ts      the page's sound; the game's console and errors from the first line
    join.ts                   what join() starts: the parts below, and what Daichi asks of them
    running.ts                the game that runs now, as the newest `ready` says
    messages.ts  link.ts      what the page and Daichi say to each other; the connection
    names.ts                  a file's name in the page, and in Daichi
    time.ts                   pause, one frame on, slower and faster
    look.ts  list.ts          what is in the game now, told when it changed; the list, by the line that made things
    screens.ts                the open screens of its content files
    editing.ts                Scene view: what is the same for every engine's editor
    open.ts                   opens Scenarios, takes and replays them, pictures them
    page.ts                   the game's content files, kept current
    files.ts                  finds the game's Scenarios, Actions and content files (in a page on Vite)
    inPlace.ts                puts new numbers into the object a game imported
    sites.ts                  which line of the game's code made a thing
    scenarios.ts  actions.ts  watches.ts  toolkit.ts  bot.ts  check.ts
    capture.ts  recorder.ts  shot.ts  take.ts  trace.ts  perf.ts
    parts.ts                  the parts of the game's own loader that the page has
    stage.ts                  what a page needs that shows one file alone
    vite.ts                   the Vite plugin that puts all this in the page
    serve.ts                  starts the game's own Vite with that plugin
    bundle.ts                 the same for a page that isn't on Vite (`kit.js`), and a small page server (phase 7)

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
| Bundles | the ones Node runs (`layout-lint`, `anim`, `retention`, `vite`, `serve-folder`) and the kit as one file for a page without Vite are built by one script, `scripts/bundles.mts` (`npm run gen:bundles`), into `crates/engine/bundles/` and stay in git, so `cargo build` needs no Node. `npm test` builds them again and compares |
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

[sections/bring-engine-code-json.md](../../../sections/bring-engine-code-json.md) explains it. It is enough for the others too: PixiJS writes `new Sprite(texture)`, `Sprite.from(texture)`, `new Text({ text, style: { fontSize } })`,
`addChild(made)`, `.position.set(x, y = x)`, `.x = x`; Three.js `new Mesh(_, _)`, `add(made)`, `.position.set(x, y, z)`, `.position.x = x`. No `code.json`: no hand edits in code and no
warnings about it.

### Hooks: `link/index.ts`

```ts
import { join } from "@daichi/kit";

const daichi = join({ id: "phaser", version });      // at page load, before the game is there
daichi.ready(hooks);                                 // when the game is up; again when the game makes a new one
```

**`kit/src/hooks.ts` is the contract**, written to be read alone. What every hook has in common:

- Every one is optional. A missing one means "can't": Daichi then doesn't offer it.
- It is asked when the answer is needed, every time. No copies are kept, so nothing has to be reported when the engine starts a scene over or drops its listeners.
- It may answer with a promise (Godot, an engine behind a page server).
- One that throws doesn't stop the game: the error is in the console, once.
- Places are in CSS pixels from the canvas's top left corner.
- `ready` may be called any number of times: the newest game counts, and `ready({})` says that there is none.

| Hook | Gives |
|---|---|
| `canvas()`, `draw()`, `picture()` | pictures and clips. `draw` draws the same moment again while time stands still; left out, the kit lets one frame run with no time in it. `picture` only where there is no canvas |
| `game`, `busy()`, `point(thing)`, `seed(n)` | what Scenarios and Actions get, when the game has settled, where to tap, its own random numbers |
| `tree()`, `rects(only?)`, `pick(x, y)` | the list, outlines, clicking. A thing says where it was made: a content file, or a line of code |
| `props(id)`, `set(id, key, value)` | its values as fields (`Field`: how each is shown, not whether it can be changed), and changing one |
| `scene()`, `numbers()` | the scene it shows; draw calls, where its cameras look, how fast its own time runs |
| `asset(file)` | takes one picture, sound or model that changed on disk. Left out: the page loads again |
| `content` | games with the engine's loader: `screens()` that are open, `place(at)` and `play(ask)` for a moment |
| `editor(host)` | Scene view: handles and dragging in the engine's own picture; `host.writable(id)` says which values of a thing made by code Daichi can write |
| `capture` | small extras for clips: `hide()` the UI, `focus()` on the hero |
| `pause`, `step`, `speed` | only for an engine whose time isn't the page's |
| `scenario()`, `action()` | only for an engine that isn't JavaScript: opens a Scenario, runs an Action, whose file has no `run` |
| `config()` | the numbers, for a game that can't import them: not JavaScript, or a page that isn't on Vite |

Everything else is the kit's: joining and joining again, the console and crashes, frames per second, time, sound, opening on a Scenario, Actions, live configs, takes, clips,
the open screens of content files (their list, outlines, clicking and layout check), finding what changed before sending it.

**Checked against the engines that come:**

| Engine | What it needed from the contract |
|---|---|
| PixiJS, Babylon.js, PlayCanvas | several ways to make the engine object: the link finds it its own way and calls `ready`. Babylon keeps `console.log` and `performance.now` for itself, so `head.ts` runs before every library |
| Godot | tree and rects come out of wasm as text, ids are its own, answers by promise; Scenarios and numbers through `scenario`, `action`, `config`. A Scenario waits for the first `config` |
| Cocos | JavaScript in the page like the others; its editor's own preview page is one more way to be ready |
| Unity, Unreal | the page only shows a stream: `picture`, `pause`, `step`, `speed`, `pick` all answer by promise |

### One link for all: what was decided

| | |
|---|---|
| **Time** | the page's clock, for all: frames, timers in order, `performance.now`, `Date`, event times, CSS and Web Animations; sound stops with it. Phaser too. Slow motion follows from it. Daichi's own code in the page asks `real` for the page's own functions |
| **Standing still while editing** | the kit holds the clock, for every engine, and lets it go when editing ends. The handles are drawn all the same: `draw` shows the same moment again, with them in it. So an editor has nothing to say about time |
| **The editor** | not merged. Phaser's and Three.js's draw inside two different engines. They share `Editor` and `EditorHost` in `hooks.ts`; the surface over the picture, clicks, keys, undo steps and writing an edit are the kit's (`editing.ts`) |
| **A file nobody takes** | a content file is saved and nothing in the running game takes it: the page loads again, on the Scenario it was on. The same for a picture or sound without an `asset` hook. No message about it, no note in the app |
| **What the page says** | either how something **is** (`link.tell`: the list, outlines, status…), sent whole, only when it changed, and again when Daichi comes back; or that something **happened** (`link.send`), sent once |

### How each side reaches an engine

| Side | How |
|---|---|
| **Rust** | `EnginePack::load(root, id)` in `crates/project/src/engine.rs`: the game's `.daichi/engine/` (phase 7), else the built-in folder, else an empty one that carries only the id. Kept on `Project`; everybody asks that |
| **The game's page** | the Vite plugin, or `serve-folder.js` for a page without Vite, gives the page the link of its own pack, else the built-in engine's (`link/index.ts`), then the game's side, `.daichi/game/link.ts`. No engine said: no link |
| **The app** | the facts come with the project from the daemon (`project.engine`), used through one hook, `useCan("pick")`. The stage page finds `engines/*/stage.ts` |
| **Agents** | `guide.md` is the skill `daichi-engine`; `guide/<name>.md` goes into the shared skill `daichi-<name>`, at the place its text marks for it, else at the end; `guide/brief.md` goes into the brief ([engines/README.md](../../../engines/README.md#the-guides)) |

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
| 5 | [One link](#phase-5-one-link) | done | 3 (4 for facts) |
| 6 | [The app knows no engine](#phase-6-the-app-knows-no-engine) | done | 4, 5 |
| 7 | [Bring your own engine](#phase-7-bring-your-own-engine) | done | 5, 6 |
| 8 | [Teach it, and use a pack again](#phase-8-teach-it-and-use-a-pack-again) | done | 7 |
| 9 | [The shared texts](#phase-9-the-shared-texts) | done | 7 |
| 10–16 | [The engines](#the-engines), one phase each | done, but for Cocos (later) and Unreal (left out) | 9 |

Daichi is refactored now and does what it did before. 7 and 8 are the new thing. Passing packs on by a link ([phases.md](phases.md), phase 6) comes after the first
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

Done. The code that joins a running game to Daichi exists once, in `kit/`. The contract is `kit/src/hooks.ts` (section 3); an engine's `link/` finds the running game and answers those questions, nothing else.

- **`head.ts`**, a classic script written into the page before every other one, by the plugin and by `daichi show` alike (`crates/engine/bundles/head.js`). It does nothing in a page Daichi didn't open.
  - **The clock.** Time = where it was at the last change + real time × speed. Timers keep when they are due on it, each its own task, in order. All of the game's animation frames run inside one real frame,
    so "right after the game drew" is known: that is where pictures, clips and frames per second come from. Faster than normal runs several game frames in one real one, so physics stays the same. One frame on = the
    timers due in 1/60 s, in order, then the frame. With 0 ms it is the same moment drawn again. `show/clock.js` is gone: `daichi show` holds the same clock and moves it by the same `step`.
  - **The sound** of the page: every `AudioContext` goes through one volume of ours, so it can stop, be silent (Scene view), and go into a clip, in every engine. Slow motion doesn't slow it.
  - **The console** from the first line, before a library keeps `console.log` for itself.
  - Vite's own client in the page gets the real timers, else a full reload would wait for a held game.
- **`join`**: hello; what Daichi asks while the game still loads waits until `ready`; the newest game counts. A page without `?daichi=` gets nothing of Daichi at all.
- **What is in the game** is looked at 4 times a second and right after an edit, a step or a pause, and told whole when it changed. Outlines: all while the game stands still or while Daichi draws them
  all; else only the selected thing's and those with a layout warning, every frame. Things made by the same line of code are put together by the kit (`list.ts`), so an engine only says which line made a thing.
- **Messages** say how something is, whole (`PageState`), or that something happened (`PageEvent`). Gone: `issue`, `issue-reset`, `safe`, `edit`, `restart-scene`, `applied`, the size of the grid, and in the daemon the note about the
  last batch of changes, which nobody read. A content file that changed on disk comes from Daichi over the link, not from the Vite plugin, so it works for every page.
- **A file nobody takes**: when a saved content file reaches the page and nothing in the running game takes it, the page loads again, on the Scenario it was on. So nothing has to be said in the app about numbers that weren't taken.
- **Said again**: when the connection is back, everything that is still true, hello first. The daemon notes when a page joined, and the app sends what it decides (speed, tool, grid, outlines) each time that is new.
- **A Scenario** opens in one function for the page's address, a pick and a take. Paused, the game runs until it is there and then stands still again. It answers with a reason when it failed or isn't there after 40 seconds;
  Scene view and Play show the reason.
- **Scene view** holds the clock in every engine, so no editor stops a game its own way. Its surface, clicks, keys, undo steps and the way of an edit into the file are the kit's (`editing.ts`); the handles are the engine's.
- **The two links**: `engines/phaser/link/hooks.ts` and `engines/three/link/hooks.ts`. Where they differed for no reason, the better one won for both: a moment that is only previewed is noted in a take, `X` changes the handles' axes, parts of screens
  can be selected, a thing's list line and its number are counted from what is there now. Three.js finds what the game draws by itself, by the scene it renders; the game hands nothing over. Its loader's loop has no pause any more.
- **The test** uses even frames, stops the page at an exact frame, and asks more: sound while paused, a Scenario started again, inputs with defaults, a picture while paused, a second `ready`, a Scenario that throws and one that never ends,
  Daichi restarting while a game runs, frames for `daichi show` and the play check. How it holds the page: `head.js` is there before the game.
- **Tried by hand**, a third engine: a plain canvas game with no library and a link of 52 lines (its few types included). The whole engines' test ran on it: it joins, pauses (0), goes on by exact frames, runs at 0.25 and 2, is listed and
  clicked, shows and changes values, opens Scenarios and says why one fails, runs Actions, gives pictures, clips and frames for `show`, is silent in Scene view, joins again after Daichi restarts, and its release holds nothing of ours. A number
  changed on disk loads the page again, on its Scenario. It isn't in the repository; `engines/README.md` has its shape.
- **Tried by hand**, Phaser held hard: its own pause menu, tweens, physics, `delayedCall`, `setInterval`, CSS and sound stand still together, and 30 single frames move each by exactly 500 ms. A tab that was hidden goes on as before. So no engine needed hooks of its
  own for time.
- **Found on the way**: a timer set for a whole number of frames could land one frame early or late, by the rounding of 16.67 ms, depending on how long the page took to load. That was why two pictures of the same moment differed faintly.
  The clock allows for it now, and a test holds it.
- **A page nobody is connected to** (`daichi show`, the tiles in the Content panel) shows the file as it is: no editor, so no handles and no camera of its own. The test keeps those pictures too and compares them.

### Phase 6. The app knows no engine

Done. No file in `apps/web` names a game engine: it reads what the engine can and shows that.

**First half: facts and honest waits**

- **One place for the facts**: `apps/web/src/data/engine.ts`. `useCan()` gives `can("pick")`; beside it the axes (3 when `dimensions` says `3d`), the unit with its snap steps (px: 4 8 16 32; else 0.1 0.25 0.5 1; the
  chosen step is kept for each unit), one copy or more, and whether the engine has a `stage.ts` (`import.meta.glob`, the names only).
- **What can't be done isn't there.** Scene (needs `tree` or a stage), the left tabs (`scenario`, `config`, `action`; Devices needs copies), Pause, Step, Speed, Screenshot, Record, Pick, the tools and snap (`edit`), the bottom tabs
  (`content`; Console needs a link). A panel with nothing left isn't there, nor its handle. An empty `can` leaves the game, Play, Restart, the device and Open in browser. `copies: 1`: no Devices, no side by side, no copy kept ready;
  Scene and Game take turns.
- **Waits.** A page that has loaded (`load` of its frame) and hasn't joined is a phase of its own, `alone`: the game is there to play, nothing lies over it. For an engine with an empty `can` that is all; for one Daichi can join, a line says
  that Daichi can't see into it, why, and gives the agent's draft for it. A wait names what it waits for, and shows the server's last line and its log.

| Where | When it never came | Now |
|---|---|---|
| `RunState`, `SharedGame` | the server runs and its port never answers | "Starting the game's server…", its last line, **Show the log** |
| the same | the page is up without the link | the game, free to click; one line in the bar above it |
| `SharedScene` | the same | a card with the same words |
| `SharedScene` | a Scenario that fails | its reason and **Try again** (since phase 5); while it waits: "Going to *name*…" |
| `SharedScene` | the project isn't known yet | nothing is loaded before it is |
| `DevicesView`, `SideBySide` | server off, page without the link | the same phases in small words; "ok" only for a game that has joined |
| `GameView` Open in browser | the server stops | the button is itself again, the card says what happened |
| `LiveGame`, `Capture`, transport | not joined | their buttons aren't there |
| `Hierarchy` | game off, nothing in it, no link, a Scenario that couldn't be opened | says which |

- **Scene view of a game without scene files** opens the game itself (`edit=1` without a Scenario): the kit waits until something is in the game and nothing moves, stops it there and starts the editor, and says why when that fails.
- **Pick** in Play: a button; the next click in the game selects, and the right panel shows the thing. Its × goes back.
- **Clicking** takes what is drawn there, by the engine's drawing order and the picture's transparent parts (`engines/phaser/link/pick.ts`).
- `numbers().cameras` gets `z`; `daichi show` says it, and counts in the engine's unit.

**Second half: one inspector** (`apps/web/src/areas/play/inspector/`)

`Field` in `kit/src/hooks.ts` says all the app needs to draw one: `key`, `value`, and where they help `label`, `row` (X, Y and Z of "Position" side by side), `group`, `kind`, `unit`, `step`, `min`, `max`, `options`.
The engine fills them; Phaser from its table, Three.js new. Where a value is written is Daichi's to know:

| The thing | Fields from | Written |
|---|---|---|
| in a content file | the file, with 2 or 3 axes | the file, also when it was picked in the running game |
| made by code, its line known | `props` | the line, for the values `code.site` finds there as plain numbers and words |
| anything else | `props` | nowhere: shown as text |

- **A drag says so before.** The app tells the page which values of the selected thing can be written (`writable`), and the editor has only the handles for those; the picture says why one is missing. A change that fails as a whole is put
  back too.
- **What could be edited before, and still can:**
  - content file: name; a screen part's anchor (with Shift and Alt), position, size, edges, pivot, raw numbers, safe area; Position, Rotation, Scale, Layer; Text: style, text, fit, overflow; Slice; Image; Shape: shape, fill, stroke;
    Stack: direction, gap, align, justify, wrap; Bind, Visible; Repeat: each, actor; an actor's Tint, Alpha and own values with Revert and Apply to actor; preview of a moment
  - made by code: x, y, angle, scale, origin, alpha, depth, visible, flip, tint, texture, frame, width, height, fill colour and alpha, radius, text, font size, family, colour, font, tile position; Make it a number, Make it a config;
    after an agent changed it: use mine, or keep
- **Shown differently than before.** A value that can't be written is text with a lock, and the lock says why; where nothing can be written there are no locks, one sentence says it. Three numbers have a row of their own under their name, since beside it they
  can't be read. A picked thing takes the right panel in Play; opening a Scenario or a setting on the left takes it back. The card under the list that said "Made by code at …" is gone: the Inspector says it.
- **Outside an engine's own handles** the picked thing has an outline drawn by the app, just outside it, with a dark line between, so it shows on a thing of any colour.
- **Deletes** `CodeInspector`, `LiveInspector`, the old `Inspector`; the packages `phaser` and `@daichi/engine-phaser` from `apps/web`; `SceneEditor` (no tab uses it any more); old tab names in the store.
- **Proven by** the engines' test, with new questions: typing a value for a thing in a content file, in code and in the running game; Z after a drag and after typing X; a thing whose place the code works out (no handle, text, nothing
  written); a server that can't start, and Try again; a page without the link; an engine Daichi has no folder for; a game without scene files in Scene view. And pictures of each, dark and light, wide and narrow.
- **Tried by hand**, the third engine of phase 5 again (a canvas game, no `editor`, no `code.json`): list, Pick, outline, values as text, no tools but the hand. With an empty `can` the same game shows the game, Play, Restart, the device and
  Open in browser, nothing else.
- **Found on the way**: a loader's copy older than this phase doesn't mark a game's screens, so `daichi content update` belongs to the phase ([moving-a-game.md](moving-a-game.md)).
- **Left for later**: a Three.js thing made in code has no known line, so its values are text; `code.json` for Three.js and a link that says the line would change that. What a mesh is made of (its shape and colour in the actor file) can't be edited in the
  Inspector; it couldn't before.

### Phase 7. Bring your own engine

An agent in the user's game joins any engine to Daichi, by one guide, without a new Daichi.

**One more place to look, not a second system**

- `EnginePack::load(root, id)` looks in the game's `.daichi/engine/`, then in the built-in folders. The pack knows where its files are (`pack.file("link/index.ts")`), and everybody who wanted a file of
  an engine asks it: the copy in the game, the content loader, the skills. So an own pack may have every part a built-in one has. Only `stage.ts` isn't used from there: Daichi's own page is built with Daichi.
- An own pack wins whole: when a game has one, nothing of the built-in folder is mixed in. A pack whose `engine.json` can't be read is no pack; `daichi check` and `daichi link` say what is wrong with it.
- `project.json` without an engine gets the own pack's `id`, and its `run` as `run.client`, as for a built-in one. A change in `.daichi/engine/` loads it again.
- **`.daichi/game/link.ts`** is loaded in the page after the pack's `link/index.ts`, as a script of its own, for every engine: live values (`watch` from `@daichi/kit`), and handing over a game that keeps itself inside a module. **`.daichi/game/guide.md`** is
  the second half of the skill `daichi-engine`; the pack's `guide.md` is the first.
- `watch` is a function of `@daichi/kit`, no longer of what `join` gives: whoever imports it can say live values, whenever.

**A page that isn't on Vite**: `serve-folder.js` in Daichi's copy, from `kit/src/serveFolder.ts`

- It serves a folder that has an `index.html`, and puts in that page what the Vite plugin puts in the others: `head.js`, then the pack's `link/index.ts`, then the game's. `@daichi/kit` is found by an import map: `kit.js`, the same `kit/src/index.ts` in one file.
  Files of `.daichi/` are served as modules, TypeScript taken off by Node itself. So a link, a Scenario and an Action are written the same way in both kinds of page. No `window.daichiKit`.
- What Vite's glob finds is a small module it writes itself (Scenarios, Actions, content files), the one import `kit.js` keeps.
- The page loads again when something in the folder changes. An engine with a build of its own hands over `build`: it runs before the page opens and after each change, and what goes wrong in it is shown in the page. The words of a Scenario or an Action
  aren't in the build, so a change there only loads the page again.
- As a command, for a plain page: `node .daichi/local/kit/serve-folder.js . $PORT`. As a function, for a pack's own program.

**The contract, where it was only drawn on paper**

| | |
|---|---|
| `scenarios()` | goes. The app lists Scenarios from their files, for every engine, so nobody saw that list |
| `scenario(id, inputs)`, `action(id, inputs)` | open a file that has no `run`: `name` and `inputs` stay in `.scenario.ts`, the work is done in the engine's own language. The defaults are filled in |
| `config(id, values)` | every file has been given, and has been answered, before the first Scenario or Action starts. A saved file it takes doesn't load the page again |
| all of them | tried with promises, in the test's own game and in Godot |

**`daichi link`**: how an agent sees its work, in any game, without touching what the user has open

- `daichi link open` starts the game when it isn't running and opens a hidden copy of its own, joined as the app would (`--scenario`, `--inputs`, `--size`, `--touch`); it says when the game didn't join, and what the page said instead. `shot`, `click`, `move`, `drag`, `key`, `eval`, `close`.
- `daichi link` prints what that copy has said, part by part. `daichi link send '<message>'` sends one message and prints what came back. `daichi link things`: the list, with places.
- One browser helper: `chrome.js` is under both this and `daichi show`; the address, the device and "is it running" are `show`'s. The copy lives in the daemon (`crates/core/src/daemon/peek.rs`), one for each agent, and goes after ten minutes without a question.
- A number is set with `daichi config set`, which the running game takes; no second command for it. `daichi link set <thing> <value>` changes a value in the copy, and says whether the user could change it in the app, and where in the code it stands. It writes no code:
  that is the user's hand edit, and stays theirs.
- Every `open` is another browser, and the old one really ends, also when it hangs. Nothing waits longer than 45 s.
- `daichi show scenario:…` points here instead of only refusing.

**What a pack may do**: its files run only when the game does: `link/` in the game's page, `run` when it is played or shown, `build` for a release. Opening a folder reads `engine.json`, `code.json` and the guide, no more. No program of it gets `DAICHI_TOKEN`, and
**the page doesn't get it either**: the link's address has the project's own link token (`device-link.token`), which opens nothing but that link. Until now the app wrote Daichi's main key in it.

**A release without `package.json`**: `build` in `engine.json` (phase 4); proven with a real build here, with nothing of Daichi in it.

**The guide**: `sections/bring-engine-skill.md` is the skill `daichi-bring-engine`; the job "Set up the engine" (`sections/play`) loads it. Beside it are `hooks.ts`, `other-engines.md` (not JavaScript, or a build of its own) and `code-json.md`, so nobody reads what isn't for
their engine. [bring-an-engine.md](bring-an-engine.md) only points there.

**What fresh agents changed.** Four agents got only the skill, a game and the `daichi` command: two for Gem Roller, two for Dodge the Creeps. The first two needed 22 minutes each, the next two, after the repairs, 15½ and 17. All four came to the end of the list; none made handles
for Scene view, and Godot's values can only be read. The packs of the second round then ran in two other games, one for each engine, written before and in another way (plain JavaScript, scenes as classes; an autoload and scenes that change), without a changed letter: by command and in the app, played by the
engines' test. What the agents stumbled over is repaired; the guide as it is after the second round hasn't been given to a fresh agent again.

| Before | Now |
|---|---|
| the guide said that a number changes in the object the game imported; it didn't | it does, on every page with Vite and for every engine (`inPlace.ts`). `config` is only for games that can't import |
| finding the line that made a thing took each pack a hundred lines | `madeHere(thing)` and `madeBy(thing)` in the kit; Phaser's link uses the same |
| the pack and the game's side waited for each other, or imported each other in a circle | nothing opens before `.daichi/game/link.ts` has run; `ready` may be called again |
| a Scenario picked over another that never ended left pause stuck | the newer one lets go of the older |
| the picture of a paused game changed at the next redraw, or stayed old after an Action | an engine without `draw` gets one frame when it stops; an Action draws again |
| an Action of Godot's, pressed while the game stood still, never answered: it waited for a frame | until it is done it gets frames in which no time passes (`GameTime.untilDone`) |
| the hidden copy of a 3D game made 20 pictures a second: headless Chrome on Linux never asks the graphics card by itself | it does now, and goes on without one where there is none |
| `daichi link` showed the errors of the page before, and of the newest only the last lines | those of this page, first and last |

**Left for later**

- `code.json` can only name what stands in the line itself. `box.position = new Vector3(1, 2, 3)` can't be written back; most Babylon.js code looks like that: **phase 11**.
- Films hold only the page's clock: an engine with its own time isn't filmed frame by frame. `stage.ts` of an own pack isn't used.
- Whoever wants to see the packs: `.experiments/refactor/phase7/` (not in git) has the agents' games of both rounds and the two second games. Phases 11 and 13 start from `round2/`.

**The test** plays a game with its own pack: `tests/engines/own/`, a small game without `package.json` whose engine runs in a worker. The page can't reach into it, its time isn't the page's, and every answer is a promise: the hard case, that anybody can run. It reads such a game's
numbers from its live values. (Saying that an engine isn't installed comes with the first engine that must be: phase 13.)

- **Done when** an agent that has only the guide joins the two games of the trial (Gem Roller, Babylon.js; Dodge the Creeps, Godot), and **the same pack, not a letter changed, works in a second game** of each engine.
  Godot is a free 67 MB download with a 1.35 GB file of templates (or 10 MB read out of it).

### Phase 8. Teach it, and use a pack again

[phases.md](phases.md), phases 3 (the screens that are left) and 4. On screen the user reads the engine's name; "pack", "link" and "hook" stay in the guides.

**One implementation**, `crates/engine/src/engine_pack.rs`, behind the app (`engine.list`, `engine.use`, `engine.back`) and the command (`daichi engine`, `daichi engine use <name or folder>`, `daichi engine back`)

- **List**: the folder's engine (what `project.json` says, or what its files show while it is no project yet), what there is to pick, and what **Go back** brings back. To pick: every folder in `engines/`, and every `.daichi/engine/` in the games Daichi remembers
  (`projects.json`), with the game's name. The same pack in five games is one line: files are compared, all but `from`.
- **Use** takes a name or a folder. A name Daichi has a folder for is that engine; any other name is only a name, as an agent may write it in `project.json`. A folder is a pack, or a game that has one; it is copied to `.daichi/engine/`, with `from` in its `engine.json`: the game's name.
- What was there goes to `.daichi/local/engine-before/`: the pack, the engine's name, `run.client`. **Back** swaps the two, so back twice is where one was. Nothing is kept when there was no engine. `.daichi/game/` is never touched.
- `run.client` belongs to the engine when the old or the new one starts the page itself (`run`); else it is the game's own and stays.
- Starting a game (`project.init`, `daichi init --engine`) takes the same name or folder.

**"Not sure yet"** is a game without an engine in `project.json`. Daichi looks again whenever a `package.json`, an engine's file or a pack appears, as before. New: it also fills in how the page starts when only that is missing, so a game that was started empty can be played as soon as there is
something to play, whichever engine it was given. An agent in such a game is told that none is picked yet. The list of games reads the name and the engine from the game itself, so it is never behind.

**The screens**

| Where | What |
|---|---|
| Open a game › **Set up Daichi here** | asks only when the folder shows no engine: "What is my-game made with?", 2D or 3D, then the engines ("ready now", "from Gem Roller"), "Another engine…" (its name), "Not sure yet". Nothing is picked beforehand: who has a game already would be past "Another engine…" before they saw it |
| Play, over the game | "Daichi doesn't know Godot yet" and **Teach it**, which first says what will happen. Then, in the same place: the agent works; it waits for the user (**Answer**); it stopped half way (**Go on**); the first moment is ready (**Play it**); "Daichi knows Godot now" (**See what works**). A page that was open from before loads again by itself |
| Settings › Project › Engine | the engine, where it came from, what works and what doesn't yet, **Change**, **Go back**, **Add more** (the same job, asked for what is missing). The line about the engine under `project.json` goes |

Scene view has nothing of its own: with an engine that can't list what is on screen the tab isn't there (phase 6), and it comes by itself. An empty folder without an engine isn't offered **Teach it**: there is nothing to teach.

Giving a game another engine in Settings stops the game that runs; Play starts it with the new one.

**Repaired on the way**

- A `.daichi/engine/` that comes or goes as a whole (moved, unpacked, another branch) is seen like one that is written file by file.
- `serve-folder.js` serves a game before it has a pack; without one it ended at once. What a build says when it fails, as Godot's pack when Godot isn't installed, stands in the middle of the page, clear of the buttons.
- "Daichi can't see into this game" said that the page has a command of its own, also when that command was the engine's.

**Tried** in the app with a fake agent, by pressing only: Gem Roller without its pack, taught (the pack of phase 7) and played from "One gem left" while the agent still worked; Lantern Drift started "from Gem Roller", whose pack found the running game before the game had anything
of its own, then with its own side, "Three lanterns left"; Dodge the Creeps on a PC without Godot. The engines' test asks it of its own small game ("Teach it"): the screens before, during and after, another engine in Settings, and back. No real agent has been started from the button.

**Left for later**

- A Scenario and numbers to tune need a few lines in the game's own code too (where a level starts, where a number is read), as in any engine. `.daichi/game/` alone gives Play, pause, Pick, Scene and live values.
- A game whose files belong to another game's pack isn't matched with it by itself: the user picks it, or the agent does (`daichi engine`).
- Who says "Not sure yet" about a game that is there already, and isn't on Vite, sees "Nothing to play yet": Settings › Project › **Pick one**, or a word to the agent.

- **Done when** a game in an unknown engine plays one Scenario without a typed command, and a second Babylon.js game started "from Gem Roller" needs only its own `.daichi/game/`.

### Phase 9. The shared texts

Done. The texts in `sections/` say what Daichi is and what holds in any engine; what an engine does its own way is in `engines/<id>/guide.md` and `engines/<id>/guide/`, and a game's own pack has the same files. Which parts there are,
what goes in each and how they reach the agent: [engines/README.md](../../../engines/README.md#the-guides).

- **One place in a text for the engine.** `<!-- engine -->` … `<!-- end -->` stands where an engine's part goes. What is written between them is for an engine without that part, so no agent meets a hole. One function
  puts a text together for a game, `for_engine` in `crates/engine/src/skills.rs`, for the skills and for the brief.
- **With and without a content loader.** Half of the texts are about scene, screen, actor and effect files, which only an engine with a `loader/` can open. `<!-- loader -->` and `<!-- no loader -->` keep the two apart:
  a Godot or Babylon.js game with its own pack no longer reads that it should make a `<id>.screen.json`, but what it can do instead. A game that has no engine yet gets the text with content files, and `daichi install`
  writes the skills again when the engine is known.
- **Phaser and Three.js** have a `guide.md` now, so their agents get `daichi-engine` too. Phaser's examples moved word for word (one comment said "below" of what now stands above).
- **What fresh agents changed.** Two agents got only what an agent in a game gets, one in a Phaser game and one in a Three.js game, and one wish that needs a screen, numbers, an effect, a sound, a Scenario and an Action. Both finished it, in 9 and
  13 minutes, and wrote down where they had to read code or guess:

| Before | Now |
|---|---|
| the layers of an effect were named, not what each takes | one table in `daichi-feel`, with the values when left out |
| the kinds of node, `"visible": "@flag"`, `props`, `radius` and text styles stood only in the code | in `daichi-content`, with a whole button in `daichi-ui` |
| an effect played on an open screen lies behind it (Phaser), or moves one part and not what is on it (Three.js) | `guide/feel.md` of both says what to do |
| two texts disagreed on whether a number in code can be changed by hand | each engine says it itself |
| "Settings" and "Art tab" for what the app calls Configs and Assets | the app's words |
| every direction named a long version that most games don't have | only where there is one |

- The kit isn't frozen yet: the first engines may still need a hook that isn't there.

---

### The engines

Each one is a folder in `engines/` with its facts, link, guide, a small demo game, a test and its answers. **If one needs a change in shared code, that is done first and named in the
report.** All seven plans end with a list "Changes in Daichi": it is out of date; the phases above contain what was right in it.

| Phase | Engine | Size | On this PC, without a licence, purchase or sign-in | Not here |
|---|---|---|---|---|
| 10 | PixiJS, done | M | everything (MIT) | |
| 11 | Babylon.js, done | S–M | everything (Apache-2.0). The trial's Gem Roller is its demo | Babylon Editor projects: need a plan of their own |
| 12 | PlayCanvas, done | M | everything for games made in code (MIT) | projects from its online editor (account) |
| 13 | Godot 4, done | L | nearly everything with GDScript, after the free download. The trial's Dodge the Creeps is its demo (code MIT, pictures CC0, music CC-BY 3.0: needs a credit) | C# (can't run in a page), Windows, macOS, iOS builds |
| 14 | Cocos 4 | later | half built, on the branch `engines-cocos`; `cocos-where-it-stands.md` there says how to go on. The owner's decision, 25 December 2026 | |
| 15 | Unity 6 | S, done; L later | recognising it, its version, a guide, "Daichi can't run Unity games yet"; a finished web build of a Unity game plays ([below](#phase-15-unity-6)) | everything else: an account and accepted terms, and seven questions Unity must answer first ([unity.md](unity.md), section 3) |
| 16 | Unreal 5 | left out | the owner's decision, 25 December 2026. [unreal.md](unreal.md) keeps the plan | |

What is shared and only one of them needs first:

| With | Shared, built once | For |
|---|---|---|
| 10 | the character player **without** a drawing part, with the engine's `characters.ts` beside it; one of our own rigged characters to compare pictures with | PixiJS, later any web engine |
| 13 | where an engine is installed (one setting for each engine and PC); `daichi anim export <id>`: every move as one sheet and one small file; scenes listed from the engine's own files; undo for a file the engine wrote | Godot, then Cocos, Unity, Unreal |

Decided where the plans disagree: numbers are imported directly (`import { values } from "./x.tuning.json"`), no copied loader · the link joins at page load · while a game is paused, clicks and keys don't reach it ·
Godot's debugger isn't used for pause ·
their own `clock`, `hold`, `real` and `web` files aren't written.

### Phase 10. PixiJS

`engines/pixi/`: every game made with PixiJS 8, however it starts its `Application` or without one, most of it with 7, and Daichi's 2D characters for any web engine. [pixijs.md](pixijs.md) is the older plan; where the two differ, this one
counts.

**The way in**

- PixiJS 8.2 and newer calls `globalThis.__PIXI_APP_INIT__(app)` for everybody who asks, also from inside a build. The link asks before the game starts, and passes on to a tool that asked first.
- The others are seen when they draw: `Application.render` and the renderer's `render` of the PixiJS the page imports, or of the `PIXI` a script tag left. So a renderer without an `Application` and version 7 join too.
- A game is there once something is on its stage, not when its `Application` is: a Scenario would start before the game exists.
- A thing is known by what it has (`renderPipeId`, `text`, `texture`), never by its class: a build makes class names short.

**Hand edits in code.** Every thing PixiJS shows comes from one base class. A class of the link goes between that and its events, and notes the line of the game that called the constructor (or `Sprite.from`); `code.json` says how such a line is
written. `editor/` draws the handles over the picture and writes through the same way; only what a line says as plain values has handles.
Two things came with it for every engine: `"passes"` names the calls that give back what they are handed (`const star = world.addChild(new Star())`), and a value the code doesn't set yet becomes a statement on the variable
before the call gets options of its own (`hero.x = 5`, not `new Hero({ x: 5 })`, which a game's own class ignores). Phaser's `add.existing` passes its object on too; its `code.json` doesn't say so yet.

**Characters, once for all web engines**

| Before | Now |
|---|---|
| each engine turns the draw list into meshes itself, plays and queues itself, sends the beats itself | `runtime/src/rig/character.ts`: all of it. An engine's part gets triangles with one blend and one colour, and draws them |
| masks: left out by every engine | the runtime cuts the triangles, so no engine needs to know about masks |
| each engine decodes the picture and waits for it in its own way | `characters.load` waits for the picture too |
| `daichi content add characters` only for an engine with a content loader | for every engine with a `loader/characters.ts`, a game's own too |

**What works, and what doesn't**

"All of it": Play, Scenarios, Actions, tuning, pause, one frame, speed, pictures and clips, the list of things, a click on one, its values, handles, and the change written into the code.

| A game made with | In Daichi |
|---|---|
| 8 with Vite and an `Application` | all of it |
| a renderer and a loop of its own without an `Application`; `RenderLayer` | all of it |
| create-pixi's template, a page without a build (import map), a build of the game's own (esbuild, webpack), a script tag (`PIXI`) | it joins, and its things have their lines. The rest is the same code, not tried in the app. In a build or by a script tag its version isn't shown; in a build, what is made before `app.init()` is done has no line |
| WebGPU | Scene view, a click, handles and the change in code; tried only on Chrome's processor drawing. Daichi's hidden copy has no WebGPU, so a game draws there with WebGL |
| `@pixi/react` | all but the code: React makes the things, so nobody knows their line |
| 7 (7.4.3) | it joins, its things have their lines, and the values in its code can be changed. Not tried in the app. Daichi's characters need 8. One trap: a new value for `addChild(new Graphics())` goes into the brackets, which 7 doesn't take. With a variable it is right |
| several `Application`s | the newest one in the page that has something on its stage; the others aren't shown. Not tried in the app |
| PixiJS in a Web Worker | the picture and the console only (tried for the older plan, not again) |

| Part | How it is |
|---|---|
| values in code | place, angle, scale, anchor, size, alpha, tint, visible, order, words, letters: written where they stand, or added. The picture (`texture`) is shown, not changed |
| a value the code works out, or a loop | shown with a lock; handles only for what is a plain value |
| Daichi's characters | drawn as Phaser, Three.js and Daichi's own picture draw them; a move saved in the Animation tab is in the running game after about 5 s, by loading its page again |
| tuning files, prices, sounds, marks | change in the running game |
| `settled()` | waits for GSAP and for an `AnimatedSprite` that ends; not for what the game's own code moves |
| scene, screen and effect files, `stage.ts` | none: see below |

**Not in it**: a content loader and `stage.ts`: nobody making a PixiJS game expects scene files, so its things live in code, its numbers in tuning files.

### Phase 11. Babylon.js

`engines/babylon/`: every game made with Babylon.js 5 to 9, 3D, however it is started. It began with the pack of phase 7's trial, and Gem Roller is its demo. [babylon.md](babylon.md) is the older plan; where the two differ, this one counts.

**The way in**

- Babylon.js keeps a list of every engine in the page, and an engine one of its scenes. The link listens at both lists, in whichever library the game has: `@babylonjs/core`, `babylonjs`, or the `BABYLON` of a script tag. Engines made late, twice or thrown
  away are followed, and so are several scenes drawn over each other.
- Only files of Babylon.js that change nothing are imported (`Culling/ray.core`, not `Culling/ray`). Many others add a feature by being imported: the game would work in Daichi and miss it in its release.
- A bundle of webpack or Rollup can't be looked into. One line in such a game puts Babylon.js on the page while developing; its guide has it.
- Drawing a paused game again runs nothing the game hangs in its frames, moves no animation, particle or physics.

**Handles** are Babylon's own (`PositionGizmo`, `RotationGizmo`, `ScaleGizmo`), in a layer of their own. They move a stand-in, never the thing: a gizmo leaves a quaternion on what it turns, and the game's `rotation.y += …` would stop working. A thing can also be
taken hold of itself and slid over the ground; a part of a UI goes over the picture. An arrow that points at the camera isn't drawn.

**Shared, for every engine**

| Before | Now |
|---|---|
| the page of a game that lacks a package the link imports didn't load | such a package is an empty module (`vite.ts`), so one link serves a game with either package |
| on a page with script tags the game ran before the link: nothing it made at once had a line | plain scripts wait for the link, in their order, also one that is written in the page (`serveFolder.ts`) |
| the first time, a game's page loaded twice, and once more when Scene view opened: Vite only then met the packages the link and its editor import | Vite prepares them at the start with the game's own (`vite.ts`) |
| Daichi stopping the game's sound looked to the game as if the phone had | the game isn't told (`sound.ts`) |

**What works, and what doesn't**

"All of it": Play, Scenarios, Actions, tuning files, pause, one frame, speed, pictures and clips, the list of things, a click on one, its values, handles, and the change written into the code. The demo, a plain game and one
with script tags answer the engines' test. The others were tried by hand with a Scenario each, without an Action or a tuning file.

| A game made with | In Daichi |
|---|---|
| `@babylonjs/core` 9 with deep imports and Vite (the demo; the official starter) | all of it |
| the `babylonjs` package with Vite | all of it |
| script tags, from the game's folder or a CDN, the code in files or in the page | all of it; its version isn't shown |
| webpack | all but the code, once the game has the line that puts `BABYLON` on the page; without it only the picture and the console |
| `react-babylonjs` 4 with React 19 | all but the code: React makes the things, so nobody knows their line |
| 5.57, 6.49, 7.0, 8.0 | all of it |
| an engine made late, twice or thrown away; a loop of its own; a scene made in a promise | all of it. In Scene view time stands still, so what a timer makes later isn't there |
| WebGPU | joins, lists, pauses, drags, writes. Tried on the graphics card over OpenGL ES only, not over Vulkan |

| Part | How it is |
|---|---|
| meshes, lights, cameras, sprites, particles, UI over the picture and on a mesh | in the list, outlined, clicked and read; a line for what the game's code makes |
| place, turn, size, colours, numbers, words | written where they stand, or added after the thing |
| a value the code works out, a colour handed in from elsewhere, a glow or shine the code doesn't set, a thing that is in no variable | shown with a lock |
| `.glb` with bones and moves | plays, pauses, its parts are listed; what the loader makes often has no line |
| physics (Havok) | plays, pauses and goes on one frame at a time; runs in the demo |
| looking around in Scene view | no: it shows what the game's own camera sees |
| node materials | drawn as ever; their numbers aren't in the Inspector |
| WebXR, projects of the Babylon.js Editor, Babylon Native, a real phone | not tried |

**Not in it**: a content loader and `stage.ts`: people lay out a place in code, or in the Babylon.js Editor, whose projects need a plan of their own.

### Phase 12. PlayCanvas

`engines/playcanvas/`: every game made with PlayCanvas in code, in all the ways that is done. [playcanvas.md](playcanvas.md) is the older plan; where the two differ, this one counts.

**The way in**

- Since 2.23 the engine tells every app's start to whoever asks (`Symbol.for("playcanvas.inspector")`), in builds too. The link asks before the game starts, and passes on to a tool that asked first. For older releases it listens at `AppBase.init`, of the package
  or of a script tag's `pc`.
- The game's app is the newest that has **drawn something**: React makes one and throws it away while it is empty, and a game may start another for a new round.
- `run` of a Scenario or an Action gets `{ app, root, game }`; `game` is what the main file puts on the window.

**Hand edits in code.** `new Entity` tells nobody, so an entity's line is the first call on it, and `code.json` leads from there to where it was made. That is why the guide has the game place a thing first and hand it to a helper after. The Inspector groups by component, in the engine's own words and units. `code.json` got what this needed, for every
engine: a vector or colour as an argument, options in an object, a component or material reached from the thing, fields of a class (in the main line since `350c1bd`).

**Handles** are PlayCanvas's own (`TranslateGizmo`, `RotateGizmo`, `ScaleGizmo`), in a layer of their own, listening on Daichi's surface instead of the canvas. An axis the code works out has no handle. Parts of the user interface move with Daichi's
pointer, since the engine has no handles for them.

**No loader**: PlayCanvas people lay out a place in code, or in the online editor. So there are no scene, screen, actor or effect files, and its numbers are tuning files the game imports.

**What works, and what doesn't**

| | npm and Vite | script tag, `createScript` | `<pc-app>` | React |
|---|---|---|---|---|
| Joins; pause, step, speed; console; live numbers | yes | yes | yes | yes |
| Scenarios, Actions, takes, pictures, clips, films | yes | yes | yes | yes |
| List, outlines, clicking a thing, reading its values | yes | yes | yes | yes |
| Typing a value or dragging a handle, written into the code | yes | yes | only what code makes | no |
| Tuning files, live | yes | not tried | not tried (the same Vite way) | not tried (the same Vite way) |
| A picture file that changes, shown at once | yes | not tried | not tried | not tried |
| Another app in the same page; the page or Daichi starting again | yes | yes | yes | yes |

| | |
|---|---|
| WebGPU | joins, lists, picks, drags, writes. Only a software graphics card could be tried here |
| Physics (Ammo), particles, 3D sound, world and screen interfaces, `.glb` with moves (`anim`) | seen working in the demo or in a test game |
| Clicking a thing with a `ShaderMaterial` | only when its shader answers the engine's picker too; the guide says how. A click finds the piece that is hit, so a thing of several pieces is best one entity |
| Release 1.77 from a script tag | joins, lists, picks, reads. No handles: they need 2.11 |
| A build published by the online editor | tried with a small one made the same way: plays, Scenarios work, things can be read; there is no code to write into |
| Projects of the online editor itself | no: they need its account |
| A fresh agent with only the skills and the `daichi` command | built "Firefly Jar" in 20 minutes: it plays, and in the app its things are picked, typed and dragged into the code |
| Splats, XR, `sprite` clips, physics with something else than Ammo, a real phone | not tried |

### Phase 13. Godot 4

`engines/godot/`, for GDScript games of Godot 4.3 to 4.8, 2D and 3D. It began with the pack of phase 7's trial. [godot.md](godot.md) is the older plan; where the two differ, this one counts.

**How the game gets into the page.** Not with an export, as the trial did it (2 to 6 s for each change), but with a pack Daichi writes itself: Godot's web player for debugging runs a project's own files as they are.
Godot itself runs only when a picture, sound or model, a class name or an import setting changed; for anything else the pack is written again in about 30 ms and the page loads. It all happens in a copy in
`.daichi/local/godot/`: the game's own folder is only read, so an open Godot editor never notices. A release is a real export of Godot's, from another copy, into `build/web`.

**A value back into the scene file.** The game in the page knows what Godot would write; `write.mjs` puts that into the text of the `.tscn` and changes nothing else. Godot's open editor asks before it reads a changed file again, so unsaved work
there is never disturbed. The place, turn, size and values of a node that stands in a `.tscn` can be changed; not what code made or keeps setting, what a container places, nor animations, tile maps and themes.

**A scene alone** is the game's own page with another first scene: our node loads the `.tscn` with scripts that don't run, puts it in the middle (or at the design's size, for a screen), and lets the view be moved.

**Built with it, naming no engine**

| | |
|---|---|
| Where the engine's program is | `program` in `engine.json`: what it is called on the PATH, where it usually stands, and its download page. People unzip Godot anywhere, so there is one setting for its place too (Settings › Project). The engine's own commands get what was found in `DAICHI_ENGINE_PROGRAM` |
| Nothing found | the owner's decision of 24 December: **Daichi downloads and installs nothing.** It says so in plain words and has one button, to the engine's own download page. The page's program says it, with `[daichi] missing: …`; the same for a part only the engine can miss, like Godot's web export templates |
| No page for another reason | a last line `[daichi] …` is what the app shows: C#, a game of Godot 3, or no project yet |
| Scenes from the engine's own files | `scenes` in `engine.json`: their endings. `levels/first.tscn` is the scene `levels.first` in Play › Scenes, and opens in Scene view alone; `daichi show scene:levels.first` pictures it for an agent |
| Values in the engine's own files | a thing's `source` can say `{ code: "main.tscn#Player" }`. The hook `write` says what to write, the command `write` gives the file's new text, and Daichi keeps the step to undo. The page doesn't load again. `daichi link set` says to an agent what the user can change there |
| `daichi anim export <id>` | every move of a character as one sheet and one small file; `sheet` in `engine.json` makes the engine's own format of it, again after every change |
| Scenarios in another language | the hook `scenario` gets the toolkit as a third argument, for `step` |
| Threads | `serveFolder` takes `headers`: a page has threads only with two of them, and only in a tab of its own |
| Two games open | pictures of a game whose port another game has came from that other game. Daichi now writes down where a game's page really is (`.daichi/local/page.port`), and `daichi show`, the tiles and the bots look there |
| Configs | where Daichi can't tell which numbers the open scene reads, Configs showed none ("No knobs for game.main yet"); now it shows them all |
| A release | works too for a game that was never open on this PC: the engine's own build is put in the game first |
| The engines' test | games whose page an engine's folder makes; edits in the engine's own scene files; games skipped in words when their engine isn't on this PC |

**How long it takes** (Dodge the Creeps, Godot 4.8, this PC)

| | |
|---|---|
| the very first open, with Godot's import | 2.9 s, up to 5 s while the PC is busy |
| opened again | 0.33 s |
| a changed script or scene, until the game is there again | 0.9 to 1.0 s |
| a new picture | 3.0 s |
| a value typed or dragged, until it is in the `.tscn` | 0.03 s, without a reload |
| `daichi link open`, an agent's own look, which starts a browser each time | 5 to 10 s |
| a release | 4 to 7 s, 34 MB (32 MB of it Godot); 11 MB to download when the web server packs it |

**What works, and what doesn't**

| | |
|---|---|
| Play, pause, one step, speed (0.25 to 2, kept exactly), pictures, recording | works; also in a game that pauses its own tree |
| Scenarios, Events, Actions, live numbers, Configs | work; written in the `.daichi/` files like any game's, or in GDScript beside them |
| Outliner, picking, Inspector | work, 2D and 3D, with Godot's own types; autoloads and instanced scenes stand under their names |
| Dragging: move, turn, size | works for what stands in a `.tscn`, 2D and 3D, and undo gives the file back byte for byte |
| Scenes alone, their pictures in Play › Scenes | work; their scripts don't run there, so what code makes isn't seen |
| A Daichi character in a Godot game | works, as `SpriteFrames`, with its beats (a foot on the ground, a hit) beside them; made again when a move changes |
| A release from Build | works: a plain web folder without anything of Daichi's. One with threads starts only where the web server sends two headers, and says so |
| Threads | work in a tab of the game's own. Inside Daichi's window the game runs without them |
| Forward+ and Mobile renderers | Godot's web has only Compatibility: the game is shown in that, so it can look plainer than on a desktop |
| Animations, tile maps, themes, curves, what a container places | seen, not changed here: Godot's editor does that better |
| C# | can't run in a page (Godot's own limit): Daichi recognises it and says so |
| GDExtension | the page asks for the right Godot player; **not tried** with a real add-on |
| Android, iOS, desktop releases of Godot's own | not made: Build makes the web one |
| Godot versions | everything on 4.8; the page, the scripts, and moving and turning by hand also on 4.3, 4.4.1, 4.5.1, 4.6 and 4.7. A game of Godot 3 is recognised, and Daichi says that Godot 4 has to turn it into one of its own first |
| macOS and Windows | the usual places are written down, **not tried** |

### Phase 15. Unity 6

`engines/unity/`: facts and a guide, no code. Unity was not run, nor its licence accepted. What nobody has seen working with the real engine isn't in, apart from commands and code samples in the guides, which
say so. [unity.md](unity.md) stays the plan for everything else. Unreal (phase 16) was made the same way and taken out again: the owner's decision of 25 December 2026.

**What a person sees.** Daichi says which engine and version it is. Play, Build, Testing and Retention need the running game: in their place stands one card, "Daichi can't run Unity games yet", with what there is instead and a button to the
agent. Settings says the same; nothing offers to teach an engine that no agent can teach here. The picker marks it "doesn't run here yet". Everything else is as in any game.

**What an agent gets.** The guide says first that the game doesn't run here, and which of the shared texts don't count because of it (no Scenarios, no tuning files). Then how such a project is arranged, what it writes itself and what
only the engine may write, how it reaches the engine if the user has it, and how to say honestly that nothing was compiled.

**Built with it, naming no engine**

| | |
|---|---|
| An engine Daichi knows and can't run | one of Daichi's own with an empty `can`, in a game without a page: `known` in the pack, `joins` in the list of engines, `useElsewhere` in the app, `needsGame` for a tab |
| `version` in `engine.json` | which version a game is made with, from the engine's own file. Settings and `daichi engine` show it |
| `source` in `engine.json` | the folder an engine takes files from (`Assets`). "Use in game", `daichi anim export` and new files go there |
| A folder that is a page already | `index.html` and no `package.json`: Daichi serves it itself. Before, Play said "Nothing to play yet" |
| Packed web builds | `serve-folder.js` tells the browser how `game.wasm.br` or `game.data.gz` is packed. Unity packs its builds like that; without it they don't start |
| VR and AR | a game in Play may ask the browser whether there are glasses. Before, it got an error, and the web build below stopped at it |

**What works, and what doesn't**

| | Unity |
|---|---|
| Recognised, also in a subfolder, with its version | works, with made-up projects |
| Its own folders (`Library`, `Saved`…) left out | works |
| A finished web build in Play | works, with a real one (Unity 2020.3, from an Apache-2.0 project), plain and packed; also from a Unity project's own `Builds/Web`. A build of Unity 6: **not tried** |
| Pictures and sounds into the project | into `Assets/`; Unity taking them in: **not tried** |
| A Daichi character | as pictures, with a small C# player in the guide. That was compiled and run on a real sheet with stand-ins for Unity's classes: the pictures, feet and beats are right. In Unity: **not tried** |
| The commands in the guide | from the official pages of December 2026, **not tried** |
| Play, Scenarios, Actions, Configs, Scenes, Testing, Build | not here |

**What has to be there before more is made**

| | Unity |
|---|---|
| Who | a person with a Unity account who accepts Unity's terms themselves, and **Unity's written answer** to the seven questions: since November 2026 the terms forbid agents and add-ons any way in but the ones Unity names |
| Where | one PC with Unity 6000.3 or newer and its web module, Unity's command line tool `unity`, and the package `com.unity.pipeline` in a test project |
| Try first | the guide's commands, one after the other, on a real project: does each exist and answer as written? |
| Second | `SheetPlayer.cs` with a character from Daichi: feet on the ground, and the picture taken in again after a move changed |
| Third | a web build with Unity's own settings in Play; how long one takes decides whether that is a way to play while working |

## 5. What each file becomes

`rt` = `runtime/src` as it was before phase 3.

| Was | Is | Phase |
|---|---|---|
| `rt/link/client.ts`, `rt/phaser/devlink.ts` | `engines/phaser/link/{index,hooks,tree,look}.ts`; what isn't Phaser's is in `kit/src/{join,running,look,open,time,shot,editing}.ts` | 3, 5 |
| `rt/link/client.three.ts`, `rt/three/devlink.ts` | `engines/three/link/{index,hooks,drawing,things}.ts`; the same | 3, 5 |
| `rt/link/kit.phaser.ts` | `engines/phaser/link/look.ts` (`busy`, `point`) | 3, 5 |
| `rt/link/{scenarios,actions,check,bot}.ts`, `kit.ts`, `shared.ts` | `kit/src/` under the same names; `toolkit.ts`, `files.ts` | 3 |
| `rt/core/{capture,recorder,take,trace,shot,parts}.ts` | `kit/src/` | 3 |
| `rt/core/{pageSound,probes}.ts` | `kit/src/sound.ts`; `kit/src/{scenarios,actions,watches}.ts` | 3, 5 |
| `crates/engine/src/show/clock.js` | `kit/src/clock.ts`, written into the page as `crates/engine/bundles/head.js` | 5 |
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
| `rt/three/{game,stage,happened}.ts` | `engines/three/link/` (`game.ts` is `drawing.ts` since phase 5: it finds the game by what it draws). Its stage draws over the game's page, so it isn't the `stage.ts` of section 2: Three.js has none yet | 3 |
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
| `apps/web`: `SharedScene`, `CodeInspector`, `Inspector`, `LiveInspector`, `Welcome`, `settings/Project`, `game/start/model` | no engine named: `data/engine.ts` says what the engine can; one inspector, `areas/play/inspector/` | 4, 6 |
| `apps/web/src/areas/characters/Viewer3D.tsx` | **stays.** Daichi's own 3D viewer draws with Three.js; it says nothing about the game | |
| `sections/**` | neutral words; the engine's part in `engines/*/guide/` | 9 |
| `runtime/schemas/`; `schemas/phaser-props.schema.json` | deleted | 3; 4 |
| `demo/prairie-panic` | `engines/phaser/demo` | 3 |

## 6. Broken today

Recorded in the baseline as it is, found on the way, or read in the code (r).

| What | Phase |
|---|---|
| `daichi lint` finds nothing wrong with a popup that is higher than the screen on one of the project's devices | any |
| `daichi link set` can't write a value of a thing that an actor file made, in a Three.js game: it says nobody knows which line made it, though `daichi link --json` names the file | any |
| Nothing takes a game off the list of games but the app: there is no command for it | any |
| `daichi config set` writes the whole tuning file in its own layout | any |
| `daichi run list` names a foreign program for a moment after a stop | any |
| An empty stage waits 45 s before Daichi says so: it can't be told from a game that still loads | any |
| No guide says how a build target is written (`web` is the only builder, `buildCmd` its setting) | any |
| "Gate" in Settings › Project is jargon; some hover texts in Studio say ⌘ on every system | any |
| A game that draws in a worker or on a timer shows no frames a second: the kit counts the page's frames, and has no hook for an engine to say its own | any |
| A web game's Scenario has no `daichi.drag`, only `tap` and `press`; Godot's has it | any |

## 7. Questions for the owner

| | Question | Recommendation |
|---|---|---|
| 1 | Games on the oldest way (`@daichi/runtime` in their `package.json`) show nothing in Play until they are changed by hand. Is there one that matters? | [moving-a-game.md](moving-a-game.md) says how to change it, step by step |
| 2 | May Daichi fetch Godot (67 MB, free) by itself after one click? | **Decided by the owner, 24 December: no.** Daichi downloads and installs nothing. Without Godot it says so in plain words, with one button that opens Godot's own download page |
| 3 | Unity: write to them with the seven questions, or leave it at "Daichi knows this is Unity, and can't run it yet"? | write to them; the small part is made (phase 15), and more waits for their answer |
| 4 | Unreal: is there somebody who will read and accept Epic's licence on one PC? | **Decided by the owner, 25 December: Unreal is left out.** |
| 5 | Cocos needs a 2.2 GB tool: should Daichi install it, or say how? | say how |
| 6 | Do people come to Daichi with games from PlayCanvas's online editor? | assume no |
