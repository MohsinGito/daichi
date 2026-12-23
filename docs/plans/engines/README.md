# Any engine: the shared plan

23 December 2026 · plan only, nothing here is built.

**Start with [refactor.md](refactor.md)**: the folders, the contract and the phases we work by. It wins over every other page here, also over rules 1 and 2 below: Phaser
and Three.js move into folders of their own. [phases.md](phases.md) is the plan before it, still good for the why. [pattern.md](pattern.md) says how every engine joins Daichi; it wins over
the engines' own pages. [bring-an-engine.md](bring-an-engine.md) is the draft guide an agent uses to bring an engine of the user's own.

This page says how Play works today. One file per engine sits beside it, with what we found out about that engine.

| Engine | Plan |
|---|---|
| Babylon.js | [babylon.md](babylon.md) |
| PixiJS | [pixijs.md](pixijs.md) |
| PlayCanvas | [playcanvas.md](playcanvas.md) |
| Cocos Creator | [cocos.md](cocos.md) |
| Godot 4 | [godot.md](godot.md) |
| Unity 6 | [unity.md](unity.md) |
| Unreal 5 | [unreal.md](unreal.md) |

## The goal

Daichi works with a game made in any engine. Phaser stays exactly as good as it is today. The engine draws the
game; Daichi asks it to show things, and keeps the panels, the saving and the undo.

The owner asked for this on 23 December 2026. The repo's rule "Games are web only, never Unity, Godot or Cocos"
(`CLAUDE.md`, `CONTRIBUTING.md`) is older and still stands in those files until the owner changes it; it does not
stop these plans being written.

## Rules for every engine

1. **Phaser code is not touched.** New engines are added beside it. Don't change `runtime/src/phaser/*`,
   `runtime/src/editor/phaser.ts`, `runtime/src/link/client.ts`, `apps/web/src/stage/main.ts`. Don't pull shared
   code out of them. Loader source in `runtime/src/core` is copied into shipped games, so changes there reach them.
2. **Messages are only added, never renamed or changed.** A message neither side knows is ignored today
   (`links.apply` returns false; `Link.onmessage` finds no handler), so adding is safe.
3. **No new checks, gates or nags on the agent's work** (`CLAUDE.md`). What an engine can't do is hidden in the
   UI or said plainly; it never blocks.
4. **Smallest change that works.** One folder per engine. No layers "just in case".
5. **The game stays the user's.** It builds and runs without Daichi. Nothing of Daichi's is in a release build.
6. **The engine's own tools come first.** Agents build scenes, UI, effects and animation the way that engine's
   people do. Daichi's files are used where they fit (tuning files always do), not forced.

## How Play works today

Read in the code on 23 December 2026. Read the files yourself before relying on a detail.

### Starting

1. `.daichi/project.json` `run` lists programs: `{ "client": { "cmd": "npm run dev", "port": 5173 } }`, with an
   optional `url`. Play uses `client`, or the first one (`useDevUrl`, `apps/web/src/areas/play/link.ts`).
   With no `port` and no `url` there is nothing to show and Play is greyed out.
2. `start_proc` (`crates/core/src/daemon/procs.rs`) runs the command with `sh -c` (`cmd /C` on Windows) in its own
   process group, stdin closed, `PORT` set, `DAICHI_TOKEN` removed. "Ready" means the TCP port answers.
3. If the command comes down to plain Vite (`dev_command`, `crates/engine/src/runtime_pkg.rs`), Daichi runs that Vite
   with its own config wrapped around the game's. That config adds the `daichiLink()` plugin
   (`runtime/src/vite/link.ts`), which puts one module script first in `<head>`: the **link client**. The game's files
   stay as they are. A command with `&&`, a pipe, or another dev server runs as written, **unlinked**. So does a game that depends on
   `@daichi/runtime`: it brings its own plugin.
4. The client file is picked by `engineOf(root)`: `client.three.ts` when `package.json` has `three` and not
   `phaser`, else `client.ts` (Phaser). **A game with neither gets the Phaser client**, whose
   `import Phaser from "phaser"` can't resolve: the game itself runs, only the link is dead. `project.json`'s `engine` (`phaser | three | other`) isn't read here.
5. The Game view opens the page in an `<iframe>`, or a `<webview>` in the desktop app when it needs mute
   (`GameFrame.tsx`; the webview only takes http on localhost). The URL gets
   `?daichi=game&device=…&safe=t,r,b,l&scenario=…&inputs={…}&daichiLink=ws://…/link?project=…&session=…&token=…`.
   The device is the frame's CSS size. Input is the browser's own: no message carries it.
6. The client opens that WebSocket and sends `hello`. It reconnects with backoff (0.25 s doubling to 5 s) and queues up
   to 500 messages meanwhile. It does **not** send `hello` again after a reconnect, so after Daichi restarts, the list, status and
   Scenarios stay empty until a reload. Phaser's too.

`GET /link` (`crates/core/src/server.rs`) takes the main token or the project's **device token**
(`link_token`, `crates/build/src/devices.rs`), which opens this socket for this project and nothing else. A client that
sends no `Origin` header (a native engine) is allowed. A message may be up to 32 MB. `session` names the running copy:
`game` (Game view), `scene` (Scene view), `popout` (opened in a browser), `grid-<device>` for each screen in the Devices tab, `compare-old-…` and `compare-new-…` for side
by side, `device-<target>` for a phone.
**Several copies of the game can run at once.**

### Messages

The full list with its types is `runtime/src/core/link.ts`; the app side is `crates/core/src/daemon/link.rs`
(`apply` and `serve`). What Play needs:

| Feature | Daichi → game | Game → Daichi |
|---|---|---|
| Connected | | `hello {engine, version, mode}`; it clears the tree, rects, lint, status, selection, scenarios, watches, props and take of that session, but keeps its logs, `perf`, tool and capture notes |
| Transport | `play`, `pause`, `step`, `timescale {scale}` | `status {scene?, layouts[], paused, scenario?}` |
| Scenarios | `scenario {id, inputs?}` | `scenarios [{id,name}]`, `scenario-done {id, ok}`, `scenario-trace`, `scenario-shot {id, png}` |
| Actions and Events | `action {id, inputs?}` (an Event is `<scenario>:<key>`); answered within 30 s | `action-done {id, ok, message?}` |
| Configs | `patch {file, ops}` (JSON Patch with JSON pointers), `reload {files}` (whole file, `null` = deleted) | `applied`, `watch {values, units?}` (at most 4× a second) |
| Moments | `moment {id, at?}` | inside `scenario-trace` |
| Old and new side by side | `take`, `replay {take}` | `take` |
| Pictures and clips | `capture {name}`, `record {action, name, settings?}` | `capture-shot {name, png}` (data URL), `capture-failed`, with `settings`: `rec-config`, `rec-clip`, `rec-end`, `rec-stop`, binary chunks (`crates/media/src/chunk.rs`); a plain `record`: `record-piece`, `record-end` (`runtime/src/core/capture.ts:206`) |
| Console, speed | | `log {level, message}`, `error {message, stack?}`, `perf {fps, ms, draws?, mem?}` (1× a second), `issue`, `issue-reset` |
| Screen | `safe {insets}` | |
| Retention | `retention-new-player` | `retention`, `retention-strip` |

Scene view adds: `select`, `tool`, `grid`, `focus`, `drop`, `state`, `edit`, `code-set`, `asset`, `reload-page` out;
`tree`, `rects`, `select`, `lint`, `props`, `patch`, `code-edit`, `tool`, `command` back.

Phaser answers all of them. Three answers fewer: it has no `edit`, `code-set`, `asset`, `reload-page` or `applied`
(`runtime/src/three/devlink.ts`). It is the better model for a new engine, but check each message.

### Scenarios

- A file `.daichi/scenarios/<group>/<id>.scenario.{ts,tsx,js,mjs}` exports `run(game, daichi, inputs)`, and as plain
  values `name`, `inputs`, `chapters`, `events`, `quickJump`. Top folders: `screens/`, `gameplay/`, `vfx/`.
- Daichi lists them by **reading the file** (`crates/index/src/code.rs`), so they show before the game runs. The game gets
  them through `import.meta.glob` (`runtime/src/link/shared.ts`) and registers each with `probes.scenario(id, …)`.
- **Picking one reloads the page** with `?scenario=<id>&inputs=…` (`playScenarioInGame`, `RunState.tsx`): a clean start
  every time. With `quickJump = true` the running game gets `play` then `scenario {id, inputs}` instead.
- On `scenario`, the client waits up to 5 s for the id to be registered and up to 8 s for `run` to settle. If either
  runs out, or `run` throws, it reloads the page on that Scenario (`forwardProbes`, `core/link.ts`). A newer pick
  cancels the older one (`Superseded`, `link/kit.ts`).
- A chapter is a Scenario called `<id>.<chapter>`. An Event is the action `<id>:<key>`.
- A Scenario in a fresh page's address has 15 s to be registered (`OPEN_MS`, `runtime/src/core/runtime.ts:182`); the 5 s and 8 s are for a quick jump.
- `run` gets the toolkit (`runtime/src/link/kit.ts`): `until`, `settled`, `happened`, `tap`, `press`, `frames`, `step`.
- **A Scenario is the real game started at that moment.** When `run` ends the player has the controls and the game goes on.
- `trace` notes which configs, moments and steps a Scenario used until a little after `run` settles.

### Actions

`.daichi/actions/<group>/<id>.action.ts` exports `run(game, inputs, daichi)`, `name`, `description`, `inputs`. What it returns
shows under the button. `needsGame = false` runs in Node without the game: `run(inputs, { root })`.

### Configs

`<id>.tuning.json` anywhere in the game's source: `values` plus `knobs` (words, range, `see`: the Scenario it shows
in) plus `presets`. Read in Rust (`crates/engine/src/configs.rs`), so **listing, editing and saving already work in any
engine**. Live change is `patch {file, ops}`; the game keeps one object per file and changes it **in place**. A knob can say
`apply: "scene"` or `"restart"` when a live change isn't enough; `restart-scene` exists as a message, but nothing in the app
or the daemon was found sending it, so check before relying on it. A change made in Play is a
**draft**: it reaches the running game at once **and is written to the file 150 ms after the last edit** (`schedule_save`,
`handlers.rs`), and stays marked unsaved. Save keeps it; Reset puts the old values back in the game and the file (`drafts.rs`).

### Pause, step, speed

Phaser pauses its own loop. `client.three.ts` holds the page: it wraps `requestAnimationFrame`, `performance.now`,
`Date.now`, `AudioContext` and media `play()`, so any game with its own loop freezes with its sound. It does not stop
`setTimeout`/`setInterval`. **Speed does nothing to a plain Three.js game's own loop**: `timescale` sets only Daichi's (`runtime/src/three/devlink.ts:418`).

### Frame by frame, and the play check

`crates/engine/src/show` opens the game in headless Chrome, replaces the page's clock (`show/clock.js`), and reads
`globalThis.__daichiCheck` (`runtime/src/link/check.ts`: `ready`, `start`, `result`, `played`, `frame`). It opens `?daichiCheck=1` without any `daichi=`, so a client that
starts only on `daichi=` never answers. **Web only**, web exports of other engines included.

### Side by side

Two fresh copies play the same recorded input with the same seed (`runtime/src/core/take.ts`): DOM pointer and key
events, and a seeded `Math.random`. **Web only.**

### Known problems, by reading, not yet reproduced

- A scene in the game's own source (`src/**/x.scene.json`) is named `scenes/x.scene.json` in edits, which the daemon looks
  for in the content folder. Dragging in such a scene may not save. (`runtime/src/phaser/world.ts`, `editor/phaser.ts`,
  `apps/web/src/areas/play/link.ts` `targetOf`.)
- Both rig players skip mask commands, so character masks may not show in the game.
- An unlinked web game keeps the "Starting the game…" note on screen, and Scene view its "Loading view…".
- More, found while trying the pattern: section 13 of [pattern.md](pattern.md).

## What we add for every engine

Moved to [pattern.md](pattern.md). The first proposals that stood here (`hello.can`, `view: window | frames`, `DAICHI_LINK`, `.scenario.json`,
`restart`, one Rust file per engine) are dropped: every game is a page, and one kit does the talking. Where an engine plan still
names them, read section 9 of the pattern.

## What an agent and a user can do: every plan answers each line

For each: what happens, what Daichi shows, and what the add-on does. "Doesn't work, and says so" is a fine answer.
"Not thought about" isn't.

**The project**
1. Empty folder, agent starts a new game in this engine.
2. Existing game opened in Daichi for the first time, made by hand or by another tool.
3. The languages and set-ups agents really pick for this engine (each language, each bundler or template, plugins,
   framework wrappers, a workspace with the game in a subfolder).
4. The game was made in the engine's own editor, and the user has that editor open at the same time as Daichi.
5. Engine missing, or a different version from what the project wants. Two versions of it.
6. The first open, when the engine has to import or compile everything.

**While the agent works**
7. The agent edits code while the game runs: what updates live, what restarts, how long it takes.
8. The code doesn't compile. The game crashes at boot. The game hangs in an endless loop.
9. The agent changes a scene file or asset the user is looking at.
10. Several agents work in the same game at once. Several games are open at once.
11. The agent runs and looks at the game itself, without Daichi's window (its own browser or a command).
12. The agent renames or deletes a Scenario, config or scene that is open.

**Play**
13. The game takes 30 s to load. The Scenario is picked before it is ready.
14. The game builds its engine object late, twice, or throws it away and makes a new one.
15. Pick a Scenario; pick another before the first is done; pick the same one again.
16. A Scenario throws, hangs, or its id doesn't exist in the game.
17. A Scenario needs state from a save, a server, or a random roll.
18. Pause during loading, a cutscene, a popup, a tween, physics, and with sound playing. Step. Slow motion.
19. The game has its own pause, its own time scale or its own fixed step.
20. A config is read every frame, or once at boot, or is inside a list. The user drags it 60 times a second.
21. The user drags a config while the agent edits the same file. Undo. Reset.
22. An action that takes 10 s, one that fails, one that loads a new scene.
23. Several screens at once (Devices tab), turned sideways, safe areas, high-density screens.
24. Touch, keyboard, gamepad, pointer lock, text fields, audio that needs a click first.
25. The game's view is hidden (another tab) and comes back.
26. Daichi restarts while the game runs. The game restarts while Daichi runs.
27. A picture or a clip of the game. A frame-by-frame strip.
28. Old and new side by side.
29. Multiplayer, a local server beside the game, a login.

**Leaving**
30. Release build for web, Android, iOS, desktop: nothing of Daichi's inside, and how we prove it.
31. Daichi is uninstalled: the game still opens, runs and builds.
