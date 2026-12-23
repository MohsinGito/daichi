# Babylon.js

23 December 2026 · plan only, nothing here is built. Builds on [README.md](README.md).
**[ran]** = run here and seen. **[doc]** = read in the official page or in the package's own source. **[think]** = not proven; it has a test in
the steps. Unless said otherwise "ran" means Babylon.js 9.40.0, Vite 8.4.5, Chrome 156 headless on Linux, against a stand-in for Daichi's
link, never against Daichi itself.

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.

## 1. In short

- Babylon.js is a web engine like Phaser and Three.js, so **nearly all of Play can work the same**: Scenarios, Actions, Events, Configs, pause,
  step, slow motion, pictures, clips, side by side, several screens at once.
- We built a trial version of the add-on and ran a small game with physics, animation, particles, sound, buttons and timers. All of that worked.
- The user's game needs no change. Daichi adds its part while the game runs from Daichi, and a release build has none of it.
- Today a Babylon game shows up but every panel is dead: Daichi hands it the Phaser add-on, which can't load.
- Scene view: seeing the list, clicking a thing and reading its settings works. **Saving a move by hand doesn't**, because most Babylon games build their
  scene in code and there is no scene file to save to. Games made in the Babylon.js Editor do have files; that comes later.
- Won't work: games that run Babylon in a background worker, and Babylon Lite (a new, separate engine).
- Size: about 550 lines of new code; the larger half can serve PixiJS and PlayCanvas too.

## 2. What we checked

| Fact | How sure | Version, where |
|---|---|---|
| Newest stable: `@babylonjs/core`, `gui`, `loaders`, `inspector`, `babylonjs` 9.40.0 (14 Dec 2026); `@babylonjs/havok` 1.3.14; `@babylonjs/lite` 1.48.0 | [ran] `npm view` | npm registry |
| Unpatched Daichi plugin + Babylon game: `Could not resolve "phaser" imported by "@daichi/runtime"`; the game itself runs; the link gets **no message at all** | [ran] | 9.40.0, Vite 8.4.5 |
| Every engine is in `EngineStore.Instances` from its constructor until `dispose()`; WebGPU too, before `initAsync` | [doc] source, [ran] for WebGL | `Engines/engineStore.js`, `Engines/abstractEngine.pure.js` |
| The add-on finds the engine and scene, with no game code, in: `@babylonjs/core` deep imports, its barrel `@babylonjs/core`, `babylonjs` (UMD), a classic `<script src="babylon.js">` | [ran] | 9.40.0 |
| Same with Babylon 8.56.2, 7.54.3 and 6.49.0 | [ran] | `ray.core` and AudioV2 don't exist in 6; the add-on copes |
| The official starter (`create-babylonjs` 9.40.0: ES6, TypeScript, Vite) links and pauses. It installs **Vite 6** (6.4.6), and Daichi's plugin works there | [ran] | its generators, run without prompts; only its file watching was set to polling, for this PC |
| One copy of Babylon in the page, with or without `optimizeDeps`, with a cold Vite cache | [ran] one page load, one engine | Vite 8.4.5 |
| Babylon takes `window.requestAnimationFrame` at call time and time from `performance.now()` | [doc] source, [ran] | `Engines/abstractEngine.functions.js` (`QueueNewFrame`), `Misc/precisionDate.js` |
| Holding the page's clock stops the update loop, animations, particles, Havok, `setInterval`, music and CSS motion to exactly 0; going on has no jump | [ran] | section 4 |
| `client.three.ts`'s way of holding frames gives Babylon two or more loops: 61 frames a second became **180** after the loop was swapped twice while held | [ran] | held `requestAnimationFrame` returns 0; Babylon's `_renderLoop` takes 0 as "none asked for" |
| `scene.animationTimeScale` slows animations only: not physics, particles or game code | [doc] source | `Animations/animatable.core.js` |
| Physics takes at most 0.1 s a frame and treats a delta ≤ 0 as 1/60 s | [doc] source | `Physics/v2/physicsEngine.js` |
| `scene.pick()` needs the game to import `@babylonjs/core/Culling/ray`; the free function `Pick` in `Culling/ray.core` doesn't | [doc] source, [ran] on the starter, which has no Ray import | 7 to 9.40.0 |
| Physics import trap: `Physics/v2/physicsEngineComponent` alone leaves `scene.enablePhysics` doing nothing, silently | [ran] | 9.40.0; `Physics/physicsEngineComponent` works |
| Havok in dev: with Vite 6.4.6 its `.wasm` isn't found unless `optimizeDeps.exclude` has `@babylonjs/havok`; with Vite 8.4.5 it works either way | [ran] | havok 1.3.14 |
| AudioV2 wakes a suspended AudioContext by itself every second and on a click | [doc] source, [ran]: ours stays quiet through both | `AudioV2/webAudio/webAudioEngine.js` |
| Babylon's logger keeps `console.log/warn/error` when its module loads, so a later wrapper misses its messages | [doc] source, [ran] | `Misc/logger.js` |
| Resizing a paused game's canvas leaves it blank | [ran] | fixed by drawing once more, section 5 |
| Babylon in a worker with an `OffscreenCanvas`, and `NullEngine`: never found; holding the page doesn't stop the worker | [ran] | 9.40.0 |
| WebGPU: engine and scene found, tree sent. **The device was lost here with and without Daichi** (headless Chrome had only a software adapter), so pictures and speed are not proven | [ran] in part | 9.40.0 |
| Babylon Lite is its own engine (`createEngine`, `registerScene`, `startEngine`), WebGPU first, no `EngineStore` | [doc] its readme | `@babylonjs/lite` 1.48.0 |
| Inspector v2 (`ShowInspector`) and the Inspector command line (`StartInspectable`) exist and work without a window | [ran] the command line | `@babylonjs/inspector` 9.40.0; [docs](https://doc.babylonjs.com/toolsAndResources/inspectorv2/), [announcement, "experimental"](https://forum.babylonjs.com/t/inspector-cli-for-ai-agents/63243) |
| Babylon.js Editor projects keep a scene as a **folder** `x.scene/` of small JSON files; `babylonjs-editor-cli pack` turns it into `public/scene/x.babylon` | [doc] source of the CLI 5.5.4-alpha.5 and [its page](https://editor.babylonjs.com/documentation/deploying/babylonjs-editor-cli) | not run |
| A release build has no trace of the add-on | [ran] `vite build` with Daichi's config, then a search in `dist/` | section 5 |

Import style and what needs a side-effect import: [ES6 support page](https://doc.babylonjs.com/setup/frameworkPackages/es6Support) [doc].

## 3. How games in this engine are made

| Kind | How we see it | Support |
|---|---|---|
| Vite + `@babylonjs/core` (deep imports or barrel). What agents pick, and the official starter | `@babylonjs/core` in `package.json` | **First** |
| Vite + `babylonjs` (UMD, `BABYLON.` everywhere) | `babylonjs` in `package.json` | **First**, same code |
| `<script src="https://cdn.babylonjs.com/babylon.js">` and no package | nothing in `package.json`; `project.json` `engine: "babylon"` | Works once `engineOf` reads `project.json`, and if a Vite dev server serves the page |
| React wrappers (`react-babylonjs` 4, `reactylon` 3) on Vite | has `@babylonjs/core` too | Should work as the engine is a normal one [think]; test in step 8 |
| Babylon.js Editor project, "Vanilla" template: `dev` is `vite` ([its package.json](https://raw.githubusercontent.com/BabylonJS/Editor/master/templates/vanillajs/package.json)) [doc] | a `.bjseditor` file, `babylonjs-editor-tools` | Play first; its scene files in step 9 |
| Editor project, Next.js template (the default), Nuxt, SolidJS; webpack or Rollup starters | `dev` isn't plain `vite` | Shows, **unlinked**, as for Phaser today |
| Babylon Lite, a worker with `OffscreenCanvas`, Babylon Native | no `EngineStore` in the page | Not supported; the guide says so |

A game with `phaser` or `three` in `package.json` keeps the client it gets today. Babylon is only looked for after those two, so no game that works
now changes.

## 4. Play, piece by piece

"Same" means: the shared code that Three.js uses does it, and it was run here with Babylon unless marked.

### Start, ready, stop

- Today: Daichi runs the game's Vite with its own config and puts the link client first in `<head>`.
- Here: the same, plus one small classic script before it, the **page clock** (section 5). It must be classic and inline: a CDN `<script>` runs before
  any module, and Babylon keeps `console` when it loads.
- The client looks for the engine before every frame and connects when the first frame is drawn. "Connected" makes the app say "running"
  (`useRunState`), so connecting earlier would send messages to a game that can't answer.
- An uncaught error before that also connects, so a crash at boot reaches the console [ran].
- Which engine: the newest one that isn't disposed, has drawn (`frameId > 0`), has a scene, and whose canvas is in the page. Asked every time, never
  kept. An engine thrown away and made again 500 ms later on a new canvas was followed [ran].
- Which scene: those drawn in the last frame, in draw order. `scene` is the first, `scenes` all of them. A HUD drawn as a second scene and a menu
  no longer drawn both came out right [ran].
- Stop: same (process group).

### The picture

Same `<iframe>`/`<webview>`. Nothing to do. A game must size its canvas and call `engine.resize()` on `resize`; the starter does.

### Input, devices, turning, safe areas, mute

- Input is the browser's own. Babylon listens for keys **on its canvas**, so a made-up key press needs the canvas focused; `press` does that first [ran].
- High-density screens: the third and fourth `Engine` arguments decide (`adaptToDeviceRatio`). Four copies at phone and tablet sizes with density 2: a touch hit the button in each [ran].
- Turning resizes the frame. While paused the canvas would go blank, so the client draws it once more with animation, physics and particles off [ran].
  The game's own `onBeforeRender` code runs in that redraw with about 0 to 3 ms.
- Safe areas: Daichi draws the outline. `?safe=` and the `safe` message do nothing in a Babylon game: there is nothing standard to pass them to. On a real phone the
  game reads `env(safe-area-inset-*)`. Leave `safe` out of `can`.
- Mute: same, by the desktop app.

### Pause, step, speed

Daichi holds the page's clock, not Babylon. Measured [ran]:

| | paused 3 s | 6 steps | on for 1 s | speed 0.25 / 0.5 / 2 / 4, over 2 s |
|---|---|---|---|---|
| `performance.now()` | 0 | +100 ms | +1003 ms | 500 / 1001 / 4003 / 8009 ms |
| `setInterval` 100 ms | 0 | 1–2 | 10 | 5 / 10 / 40 / 81 |
| game's update | 0 | 6 | 60 | 120 / 120 / 240 / 480 frames |
| mesh moved by code, 2 units/s | 0 | 0.20 | 2.0 | 1 / 2 / 8 / 16 |
| animation, Havok, particles | 0 | move | no jump | move with it |
| AudioV2 music | 0, silent | silent | goes on where it was | normal speed (sound isn't slowed) |
| CSS motion | 0 | 0 | goes on | follows [think] |

- Why not `engine.stopRenderLoop()`: it leaves timers, sound and the game's own loops running, and the game may call `runRenderLoop` again.
- Pause takes effect at the end of a frame, so the picture is whole and a copy is kept.
- A step is 1/60 s: timers that are due, then one frame. With `maxFPS = 30` two steps make one drawn frame [ran]. That is right: it is one tick of the clock.
- Speeds above 1 draw several game frames in one real frame, each at most 1/60 s long, because physics takes at most 0.1 s a frame.
- Fixed step (`deterministicLockstep`): 2 s gave 120 steps; 4 steps while held gave 4 [ran].
- The game's own pause and `animationTimeScale` stay as the game set them. Play in Daichi doesn't undo a game's own pause.
- Not held: `new Date()` (only `Date.now()` is), a worker, a WebXR session (it has its own frames: `customAnimationFrameRequester`) [doc], server messages, `fetch`.
  A promise that waits for a timer or a frame waits too.
- While held, Vite's own reload after a code save waits on a page timer and never comes. The client reloads by itself on `vite:beforeFullReload` [ran, first broken then fixed].

### Start over, Scenarios, quick jump, chapters

- Start over: reloads the page, same. `.scenario.ts` files, the list and `?scenario=` are the same.
- `run` gets `game = { engine, scene, scenes, camera, game }`. The first four are read live. `game` is what the game put on `window.game`. **The agent has to
  put its own things there**; Babylon can't tell a level from a menu.
- Fresh start: `run` began after the first drawn frame and settled in 2 s [ran]. A level that loads files isn't there yet, so a Scenario starts with
  `await daichi.until(() => game.game?.level, "the level")`.
- The 15 s limit for an unknown id (`OPEN_MS`, `runtime/src/core/runtime.ts`) counts from when the client finds the game, so a slow load doesn't use it up. An id that
  doesn't exist gave `ok: false` after 15.1 s [ran].
- Quick jump (`quickJump = true`): nothing is cleaned for the game. Its `run` must dispose the old scene. Picking twice in a row gave one `scenario-done` and one
  live scene [ran]. A run that hangs reloads the page after 8.1 s, and the next pick worked [ran].
- Chapters (`door.tap`): same [ran].

### The toolkit

| Call | Here |
|---|---|
| `until` | same; checks once a frame; pause holds it |
| `settled` | waits while any drawn scene isn't `isReady(false)`, has a running `Animatable` that **doesn't loop**, or a started particle system with `targetStopDuration > 0`. Measured: an idle loop and endless particles 35 ms; a 1 s group 1063 ms; the same group looping 33 ms; particles that stop after 0.5 s and live 1 s 2582 ms [ran]. Physics, `setTimeout` and movement in the game's own code aren't seen: use `until` |
| `happened` | sounds of AudioV2 as `sound:<name>` [ran]. Old `Sound` objects aren't noted. Anything else the game's own effects note |
| `tap` | a mesh or node (its middle, projected), a GUI control, a `Vector3`, or `{x, y}`. Hits GUI buttons and meshes [ran]. Two taps on the same place close together become Babylon's double tap (`POINTERDOUBLETAP`, 64), not a second `POINTERTAP` [ran]: put `await daichi.frames(30)` between |
| `press` | same, canvas focused first [ran] |
| `frames`, `step` | same |

### Events, Actions

Same files, same `run`. What it returns shows, a thrown error's message shows, an unknown id says so [ran]. An action over 30 s is reported as no answer by the daemon, as today.

### Configs and watches

- Files, list, sliders, drafts, undo, reset, save: same, in Rust.
- Live: the game must read numbers through a reader that keeps one object per file. 60 changes a second reached the same object, and adding to a list worked [ran].
- **There is no reader for Babylon yet**: `daichi content add` refuses, as `package.json` has none of the engines it knows (`engine_of`, `crates/engine/src/loader.rs`).
  Section 5 has a small one, made only of files the Three.js loader already uses. It ran in the test game and in its release build.
- Values copied at boot (a physics mass, a pool size, an animation's speed) need `content.onConfigChange((id) => …)`. In Babylon: `aggregate.body.setMassProperties({ mass })`, `group.speedRatio = …`.
- A tuning file saved while paused reaches the object [ran]; the picture changes on the next step or Play.
- Watches (`probes.watch`): the same shared code; a plain game has no call for it today either.

### Moments, console, errors, speed

- Moments: the game has no Daichi runtime in it, so nothing sends them by itself. `daichi.step(…)` shows in the trace, which came 1.5 s after `scenario-done` [ran].
- Console: kept from the page's first line by the page clock, then sent. Babylon's own messages come through [ran].
- `perf`: real frames a second and draw calls. `engine._drawCalls.current` only adds up, so the client sends the difference per frame (7 for the test game) [ran].

### Pictures, clips, frame by frame, side by side

- Picture: taken right after a drawn frame, so `preserveDrawingBuffer` isn't needed. While paused, the kept copy [ran].
- Clip: the shared capture. Chrome here has no H.264, so it fell to the `MediaRecorder` path: a 2.5 s file with VP9 picture and Opus sound of AudioV2 music [ran]. The H.264 path is not tried here.
- Frame by frame: `crates/engine/src/show/clock.js` was loaded before the page clock; `__daichiCheck.ready()` came true and 60 of its steps moved the game 1000 ms and 60 updates [ran]. The `daichi` command itself wasn't run.
- Side by side: a recorded drag and key press played in two fresh copies ended at camera angle −2.7700 and −2.7701, ball height 8.458 and 8.460 [ran]. Close, not equal: frames don't fall at the same moments. Physics piles will drift apart.

### Reconnecting, several copies

- Daichi goes and comes back while the game is paused: with today's `core/link.ts` it never reconnects, since its timer is held too. With the change in section 10
  it reconnected and sent `hello`, `scenarios`, `status` (paused) and `tree` again [ran].
- Four copies at once, each its own socket [ran]. Chrome allows about 16 WebGL contexts in a page's process [think]; the Devices tab is under that.

### How the agent runs and sees the game

- `daichi`'s own shot commands, as for Phaser. Its own browser on the dev URL also works; the page is the plain game.
- Babylon's own Inspector command line [ran]: in dev code `StartInspectable(scene)`, then `npx @babylonjs/inspector --session`, `--session 1 --command query-mesh`, `take-screenshot`, `get-count-stats`,
  `start-perf-trace`. It needs `@babylonjs/inspector` and its peers (185 packages, 800 MB installed) and is marked experimental. An option for the agent, not something Daichi sets up.
  It uses ports 4400 and 4401, so two games at once need a `.babyloninspector` file with other ports.

## 5. The add-on

Nothing goes into the game except the config reader, and only when the agent runs `daichi content add`.

| File | What | In the game's folder? |
|---|---|---|
| `runtime/src/link/clock.page.js` | the page clock; plain JavaScript, put inline as the first script | no, only in Daichi's copy under `.daichi/local/link/runtime/` |
| `runtime/src/link/web.ts` | the link client for any web engine without a renderer of ours: `start(engine)` | no |
| `runtime/src/web/babylon.ts` | Babylon's part: find, tree, rects, pick, busy, point, redraw | no |
| `runtime/src/link/client.babylon.ts` | three lines: `start(babylon)` | no |
| `runtime/src/loader.web.ts` | the config reader | yes, copied as `content-loader/` (9 files), the game's own from then on |

- **Updated** with Daichi: `ensure_link` rewrites the copy when its stamp differs, as today.
- **Release**: the plugin has `apply: "serve"`, so `vite build` never adds it, even with Daichi's config. Built and searched: no `__daichi`, no `daichiLink`, no `virtual:daichi-babylon` in `dist/` [ran].
  The existing gate (`LINK_MARKER`, `crates/engine/src/checks/gate.rs`) covers it, since `web.ts` imports `core/link.ts`.
- **Never import a Babylon module with side effects from the link** (`Culling/ray`, `Gizmos/*`). It would add the missing method to the game's prototypes while in Daichi,
  and the release would then fail where dev worked. Use the `.core` functions. Ids of things are `uniqueId`, new on each load.

### The virtual module

The add-on must read the **game's** copy of Babylon. The plugin serves `virtual:daichi-babylon`, whose text depends on what is installed:

```js
export const version = "9.40.0";                                   // from the package's package.json
export { EngineStore } from "@babylonjs/core/Engines/engineStore";
export { Pick } from "@babylonjs/core/Culling/ray.core";           // only lines whose file exists (not in 6.x)
export { AudioEngineV2 } from "@babylonjs/core/AudioV2/abstractAudio/audioEngineV2";
// with `babylonjs` instead: import * as B from "babylonjs"; const M = B.default?.EngineStore ? B.default : B; then the same names
```

Look for the package in `node_modules` from the game's folder upwards (workspaces). Add the same paths to `optimizeDeps.include` in the plugin's `config()` hook, minus anything under the
game's own `optimizeDeps.exclude`. It also worked without `include` and with `@babylonjs/core` excluded [ran]; `include` saves Vite a second pass.

### The page clock, whole and as it ran

```js
// The page's clock, held for Daichi (dev only): the first script in the page, before any library.
// Everything the game counts time with (animation frames, timers, performance.now, Date.now, sound,
// media, CSS motion) stops, steps and changes speed together. Daichi's own code uses `real`.
(() => {
  if (globalThis.__daichiPage) return;
  const g = globalThis;
  const real = {
    raf: g.requestAnimationFrame.bind(g),
    now: performance.now.bind(performance),
    date: Date.now.bind(Date),
    setTimeout: g.setTimeout.bind(g),
    clearTimeout: g.clearTimeout.bind(g),
    setInterval: g.setInterval.bind(g),
    clearInterval: g.clearInterval.bind(g),
  };
  const STEP = 1000 / 60;
  let held = false;
  let speed = 1;
  let steps = 0;
  // Game time = base + (real - since) * speed; while held it is `base`.
  let since = real.now();
  let base = since;
  const dateOff = real.date() - since;
  const rate = () => (held ? 0 : speed);
  /** The time a sub-frame runs at (speeds above 1 draw several game frames in one real one). */
  let fixed;
  const now = () => fixed ?? base + (real.now() - since) * rate();
  /** Moves the anchor to this moment, `add` ms further on the game's clock. */
  const anchor = (add = 0) => {
    base = now() + add;
    since = real.now();
  };
  performance.now = now;
  Date.now = () => Math.round(dateOff + now());
  // --- timers: each keeps when it is due on the game's clock ---
  let ids = 1e9;
  const timers = new Map();
  const arm = (id, t) => {
    if (held) return;
    t.real = real.setTimeout(() => fire(id), Math.max(0, (t.due - now()) / speed));
  };
  const fire = (id) => {
    const t = timers.get(id);
    if (!t) return;
    if (t.every === undefined) timers.delete(id);
    else {
      t.due = Math.max(t.due + t.every, now());
      arm(id, t);
    }
    t.fn(...t.args);
  };
  const add = (fn, ms, args, every) => {
    const id = ids++;
    const d = Math.max(0, Number(ms) || 0);
    const t = { fn: typeof fn === "function" ? fn : new Function(String(fn)), args, due: now() + d };
    if (every) t.every = Math.max(d, 4);
    timers.set(id, t);
    arm(id, t);
    return id;
  };
  const clear = (id) => {
    const t = timers.get(id);
    if (!t) return real.clearTimeout(id);
    real.clearTimeout(t.real);
    timers.delete(id);
  };
  const rearm = () => {
    for (const [id, t] of timers) {
      real.clearTimeout(t.real);
      arm(id, t);
    }
  };
  g.setTimeout = (fn, ms, ...args) => add(fn, ms, args, false);
  g.setInterval = (fn, ms, ...args) => add(fn, ms, args, true);
  g.clearTimeout = clear;
  g.clearInterval = clear;
  // --- animation frames: all of the game's run inside one real frame, so "after the frame" is known ---
  let frames = new Map();
  let running;
  g.requestAnimationFrame = (fn) => {
    const id = ids++;
    frames.set(id, fn);
    return id;
  };
  g.cancelAnimationFrame = (id) => void (frames.delete(id), running?.delete(id));
  const before = new Set();
  const after = new Set();
  const report = (e) => real.setTimeout(() => { throw e; }, 0);
  const each = (list, ...a) => { for (const fn of [...list]) try { fn(...a); } catch (e) { report(e); } };
  const run = (end = true) => {
    const due = (running = frames);
    frames = new Map();
    const t = now();
    each(before);
    const n = due.size;
    // A frame cancelled by an earlier one is gone from `due` by the time its turn comes.
    for (const [, fn] of due) try { fn(t); } catch (e) { report(e); }
    running = undefined;
    each(after, n, end);
  };
  let last = base;
  const loop = () => {
    real.raf(loop);
    if (!held) {
      const to = now();
      const n = Math.ceil(speed);
      for (let i = 1; i <= n; i++) {
        if (n > 1) fixed = last + ((to - last) * i) / n;
        run(i === n);
        if (held) break;
      }
      fixed = undefined;
      last = to;
      return;
    }
    if (steps === 0) return each(before);
    steps--;
    anchor(STEP);
    for (const [id, t] of [...timers].sort((a, b) => a[1].due - b[1].due)) if (t.due <= now()) fire(id);
    run();
    last = now();
  };
  real.raf(loop);
  // --- sound and media ---
  const contexts = new Set();
  const taps = new WeakMap();
  const Real = g.AudioContext;
  let quiet;
  if (Real) {
    g.AudioContext = class extends Real {
      constructor(o) { super(o); contexts.add(this); }
      // The game (or its engine) asking for sound while held waits for the game to go on.
      resume() { if (!held) return super.resume(); quiet.contexts.add(this); return Promise.resolve(); }
      close() { contexts.delete(this); return super.close(); }
      _go() { return super.resume(); }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...a) {
      if (to instanceof AudioDestinationNode && contexts.has(this.context)) {
        let tap = taps.get(this.context);
        if (!tap) taps.set(this.context, (tap = this.context.createMediaStreamDestination()));
        connect.call(this, tap);
      }
      return connect.call(this, to, ...a);
    };
  }
  const media = new Set();
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    media.add(this);
    if (!held) return play.call(this);
    quiet.media.add(this);
    return Promise.resolve();
  };
  const css = (fn) => { for (const a of document.getAnimations?.() ?? []) try { fn(a); } catch {} };
  const hold = (on) => {
    if (on === held) return;
    anchor();
    held = on;
    if (on) {
      for (const t of timers.values()) real.clearTimeout(t.real);
      quiet = { contexts: new Set([...contexts].filter((c) => c.state === "running")), media: new Set([...media].filter((m) => !m.paused)), css: new Set() };
      for (const c of quiet.contexts) void c.suspend();
      for (const m of quiet.media) m.pause();
      css((a) => { if (a.playState === "running") { a.pause(); quiet.css.add(a); } });
    } else {
      steps = 0;
      rearm();
      for (const c of quiet.contexts) void c._go?.();
      for (const m of quiet.media) void play.call(m).catch(() => {});
      for (const a of quiet.css) a.play();
      quiet = undefined;
    }
  };
  // --- console: from the first line, before any library keeps `console.log` for itself ---
  const early = [];
  let tell = (...line) => void (early.length < 500 && early.push(line));
  const text = (a) => {
    if (typeof a === "string") return a;
    if (a instanceof Error) return a.stack ?? a.message;
    try { return JSON.stringify(a); } catch { return String(a); }
  };
  for (const level of ["log", "info", "warn", "error"]) {
    const orig = console[level];
    console[level] = (...a) => { orig.apply(console, a); tell(level, a.map(text).join(" ").slice(0, 4000)); };
  }
  addEventListener("error", (e) => e.message && tell("uncaught", e.message, e.error?.stack));
  addEventListener("unhandledrejection", (e) => tell("uncaught", e.reason instanceof Error ? e.reason.message : String(e.reason), e.reason?.stack));
  g.__daichiReal = real;
  g.__daichiPage = {
    real, now, hold,
    get held() { return held; },
    get speed() { return speed; },
    step() { if (held) steps++; },
    setSpeed(s) { anchor(); speed = Math.max(0.01, s); css((a) => a.updatePlaybackRate(speed)); rearm(); },
    before: (fn) => (before.add(fn), () => before.delete(fn)),
    after: (fn) => (after.add(fn), () => after.delete(fn)),
    streams: () => [...contexts].map((c) => taps.get(c)?.stream).filter(Boolean),
    lines: (fn) => { tell = fn; for (const l of early.splice(0)) fn(...l); },
  };
})();
```

### Babylon's part, as it ran

```ts
/** Babylon.js for the web link: finds the running engine and reads its scene. Changes nothing in Babylon. */
import type { AbstractEngine, AbstractMesh, Camera, Node, Scene } from "@babylonjs/core";
// What the installed package has (`@babylonjs/core`, `babylonjs`), or `window.BABYLON` for a page script.
import * as B from "virtual:daichi-babylon";
import type { Rect } from "../core/layout";
import type { CodeProps, TreeNode } from "../core/link";
import type { WebEngine, WebGame } from "../link/web";
/** Whichever copy the game's engine came from: the package, or the one a page script put on `window`. */
const lib = () => [B as any, (globalThis as any).BABYLON].find((b) => b?.EngineStore?.Instances.length) as typeof B | undefined;
/** The engine that draws to the page now: the newest one with a canvas in the page that has drawn. */
const engine = (): AbstractEngine | undefined => (lib()?.EngineStore?.Instances as AbstractEngine[] | undefined)?.findLast((e) => !e.isDisposed && e.frameId > 0 && e.scenes.length > 0 && e.getRenderingCanvas()?.isConnected);
/**
 * The scenes on screen, in the order they are drawn: a game can draw its HUD as a second scene over
 * the first. `scene` is the first one.
 */
const shown = (): Scene[] => {
  const live = engine()?.scenes.filter((s) => !s.isDisposed && drawn.has(s)) ?? [];
  const last = Math.max(...live.map((s) => drawn.get(s)!.frame));
  return live.filter((s) => drawn.get(s)!.frame === last).sort((a, b) => drawn.get(a)!.order - drawn.get(b)!.order);
};
const scene = (): Scene | undefined => shown()[0];
/** When each scene was last drawn: the engine's frame, and its turn. */
const drawn = new WeakMap<Scene, { frame: number; order: number }>();
const watched = new WeakSet<object>();
/** Draw calls in the last frame (`_drawCalls` only adds up unless the game has instrumentation on). */
let perFrame: number | undefined, total = 0;
const count = (e: any) => { const c = e._drawCalls?.current; if (c === undefined) return; perFrame = c >= total ? c - total : c; total = c; };
let order = 0;
/** Canvas pixels per CSS pixel. */
const ratio = (e: AbstractEngine) => 1 / e.getHardwareScalingLevel();
const moving = (s: Scene) =>
  !s.isReady(false) ||
  (s.animationsEnabled && s.animatables.some((a) => a.animationStarted && !a.paused && !a.loopAnimation)) ||
  s.particleSystems.some((p) => p.isStarted() && p.targetStopDuration > 0);
const busy = () => { const all = shown(); return !all.length || all.some(moving); };
const project = (s: Scene, p: any) => {
  const e = s.getEngine(); const cam = s.activeCamera!; const w = e.getRenderWidth(), h = e.getRenderHeight();
  const V = p.constructor; const M = s.getTransformMatrix().constructor as any;
  return V.Project(p, M.IdentityReadOnly, s.getTransformMatrix(), cam.viewport.toGlobal(w, h));
};
const gui = (s: Scene) => s.textures.filter((t) => t.getClassName() === "AdvancedDynamicTexture") as any[];
const guiScale = (adt: any, e: AbstractEngine) => { const s = adt.getSize(); return { x: e.getRenderWidth() / s.width, y: e.getRenderHeight() / s.height }; };
const box = (s: Scene, m: AbstractMesh): Rect | undefined => {
  if (!m.getBoundingInfo || !m.isEnabled() || !m.getTotalVertices?.()) return undefined;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const v of m.getBoundingInfo().boundingBox.vectorsWorld) { const p = project(s, v); if (p.z < 0 || p.z > 1) return undefined; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const r = ratio(s.getEngine()); return { x: x0 / r, y: y0 / r, w: (x1 - x0) / r, h: (y1 - y0) / r };
};
const point = (t: any): { x: number; y: number } | undefined => {
  const s: Scene | undefined = t?._host?.getScene?.() ?? t?.getScene?.() ?? scene(); if (!s || !t) return undefined;
  if (t._currentMeasure && t._host) { const k = guiScale(t._host, s.getEngine()); const m = t._currentMeasure; return { x: (m.left + m.width / 2) * k.x, y: (m.top + m.height / 2) * k.y }; }
  const at = t.getBoundingInfo ? t.getBoundingInfo().boundingBox.centerWorld : t.getAbsolutePosition?.() ?? (t.z !== undefined ? t : undefined);
  if (!at) return undefined; const p = project(s, at); return { x: p.x, y: p.y };
};
const ids = new Map<string, any>();
const tree = (): TreeNode[] => {
  const out: TreeNode[] = []; ids.clear();
  const add = (id: string, o: any, name: string, type: string, parent: string | undefined, visible: boolean) => { ids.set(id, o); out.push({ id, name, type, ...(parent ? { parent } : {}), source: { code: "scene" }, visible }); };
  const walk = (n: Node, parent?: string) => { if ((n as any).reservedDataStore?.hidden) return; const id = `b:${n.uniqueId}`; add(id, n, n.name || n.getClassName(), n.getClassName(), parent, n.isEnabled(false) && (n as any).isVisible !== false); for (const c of n.getChildren()) walk(c, id); };
  const control = (c: any, parent: string) => { const id = `u:${c.uniqueId}`; add(id, c, c.name || c.getClassName(), c.getClassName(), parent, c.isVisible); for (const k of c.children ?? []) control(k, id); };
  for (const s of shown()) {
    for (const n of s.rootNodes) walk(n);
    for (const p of s.particleSystems) add(`p:${p.uniqueId ?? p.id}`, p, p.name, "ParticleSystem", undefined, p.isStarted());
    for (const t of gui(s)) { const root = `ui:${t.uniqueId}`; add(root, t, t.name || "UI", "AdvancedDynamicTexture", undefined, true); for (const c of t.rootContainer.children) control(c, root); }
  }
  return out;
};
const rects = (only?: string): Record<string, Rect> => {
  const e = engine(); const out: Record<string, Rect> = {}; if (!e) return out; const r = ratio(e);
  for (const [id, o] of ids) {
    if (only && id !== only) continue;
    if (id.startsWith("u:")) { const k = guiScale(o._host, e); const m = o._currentMeasure; if (o.isVisible) out[id] = { x: (m.left * k.x) / r, y: (m.top * k.y) / r, w: (m.width * k.x) / r, h: (m.height * k.y) / r }; }
    else if (id.startsWith("b:")) { const b = box(o.getScene(), o); if (b) out[id] = b; }
  }
  for (const k in out) for (const p of ["x", "y", "w", "h"] as const) out[k]![p] = Math.round(out[k]![p] * 10) / 10;
  return out;
};
/** Draws what the last frame drew once more, with nothing moving (the page's clock is held). */
const redraw = () => {
  const e = engine(); if (!e) return;
  const all = shown();
  e.beginFrame();
  for (const s of all) {
    const was = [s.physicsEnabled, s.animationsEnabled, s.particlesEnabled] as const;
    s.physicsEnabled = s.animationsEnabled = s.particlesEnabled = false;
    try { s.render(); } finally { [s.physicsEnabled, s.animationsEnabled, s.particlesEnabled] = was; }
  }
  e.endFrame();
};
/** The topmost thing at a point in canvas CSS px: UI first, then the scenes from the top one down. */
const pick = (x: number, y: number): string | null => {
  tree(); const rs = rects();
  const ui = [...ids.keys()].filter((id) => id.startsWith("u:") && rs[id]).findLast((id) => { const b = rs[id]!; return x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h; });
  if (ui) return ui;
  const ok = (m: AbstractMesh) => m.isEnabled() && m.isVisible; const l = lib()!;
  for (const s of shown().reverse()) { const hit = l.Pick ? l.Pick(s, x, y, ok) : s.pick(x, y, ok); if (hit?.pickedMesh) return `b:${hit.pickedMesh.uniqueId}`; }
  return null;
};
const props = (id: string): CodeProps | undefined => {
  const o = ids.get(id); if (!o) return undefined; const v = (p: any) => (p ? [p.x, p.y, p.z].map((n: number) => Math.round(n * 1000) / 1000) : undefined); const values: Record<string, any> = {};
  for (const k of ["position", "rotation", "scaling"]) if (o[k]) values[k] = v(o[k]); if (o.material) values.material = o.material.name; if (typeof o.visibility === "number") values.visibility = o.visibility;
  return { type: o.getClassName(), name: o.name, n: 0, count: 1, values };
};
export const babylon: WebEngine = {
  id: "babylon",
  version: B.version,
  find(): WebGame | undefined {
    if (!engine()) return undefined;
    return {
      arg: { get engine() { return engine(); }, get scene() { return scene(); }, get scenes() { return shown(); }, get camera(): Camera | null | undefined { return scene()?.activeCamera; }, get game() { return (window as any).game; } },
      canvas: () => engine()?.getRenderingCanvas() ?? undefined,
      kit: { busy, point },
      draws: () => perFrame,
      numbers: () => { const c = scene()?.activeCamera; if (!c) return null; const p = c.globalPosition; return { cameras: [{ name: c.name, x: p.x, y: p.y, zoom: 1 }], timeScale: 1 }; },
      tree, rects, pick, props, redraw,
    };
  },
  watch(note) {
    const now = engine(); if (now) count(now);
    for (const e of (lib()?.EngineStore?.Instances ?? []) as AbstractEngine[]) for (const s of e.scenes) {
      if (watched.has(s)) continue; watched.add(s);
      s.onAfterRenderObservable.add(() => drawn.set(s, { frame: e.frameId, order: ++order }));
    }
    for (const a of (lib()?.AudioEngineV2?.Instances ?? []) as any[]) for (const s of a.sounds ?? []) {
      if (watched.has(s) || typeof s.play !== "function") continue; watched.add(s);
      const play = s.play; s.play = function (...x: unknown[]) { note(`sound:${s.name}`); return play.apply(this, x); };
    }
  },
};
```

### The shared client: the parts that aren't obvious

The code in this section is the trial as it ran. Types are loose and lines are long: make it pass `npm run lint` and `npm run typecheck` before anything else.

The rest of `web.ts` is wiring that `client.three.ts` also does: `DaichiRuntime`, `registerScenarios`, `registerActions`, `installCheck`, `forwardProbes`, `forwardCapture`, `patch`, `reload`, `pick`, `select`.

```ts
export interface WebGame {
  arg: unknown;                                   // what a Scenario's `run` gets as `game`; fields read live
  canvas(): HTMLCanvasElement | undefined;
  kit?: Partial<KitDeps>;                         // busy, point
  draws?(): number | undefined;
  numbers?(): FrameNumbers | null;                // for frame by frame
  tree?(): TreeNode[]; rects?(only?: string): Record<string, Rect>;
  pick?(x: number, y: number): string | null; props?(id: string): CodeProps | undefined;
  redraw?(): void;                                // once more, with nothing moving
}
export interface WebEngine { id: string; version: string; find(): WebGame | undefined; watch?(note: (what: string) => void): void }

// inside start(engine): `page` is globalThis.__daichiPage, `mode` is readMode(location.search)
  const connect = () => {
    if (link || !mode.link) return link;
    link = new Link(mode.link);
    const hello = () => link?.send({ type: "hello", engine: engine.id, version: engine.version, mode: mode.mode });
    hello();
    link.again = () => { hello(); resend(); status(); };
    page.lines((level, message, stack) => link?.send(level === "uncaught" ? { type: "error", message, ...(stack ? { stack } : {}) } : { type: "log", level: level as "log", message }));
    link.on("pause", pause);
    link.on("play", () => { pausing = false; page.hold(false); status(); });
    link.on("step", () => page.step());
    link.on("timescale", (m) => page.setSpeed(m.scale || 0.01));
    link.on("restart-scene", () => location.reload());
    link.on("reload-page", () => location.reload());
    return link;
  };
  addEventListener("error", () => page.real.setTimeout(connect, 0));
  addEventListener("unhandledrejection", () => page.real.setTimeout(connect, 0));
  // Vite waits a moment on the page's timers before it reloads: while held that would never come.
  import.meta.hot?.on("vite:beforeFullReload", () => page.real.setTimeout(() => location.reload(), 50));
  let resend = () => {};
  let sent = "";
  let shown: string | undefined;
  const status = () => link?.send({ type: "status", layouts: [], paused: page.held, ...(shown ? { scenario: shown } : {}) });
  let still: HTMLCanvasElement | undefined;
  let game: WebGame | undefined;
  /** Keeps the frame just drawn: a paused canvas can't be read later (WebGL and WebGPU clear it). */
  const keep = () => {
    const c = game?.canvas();
    if (!c?.width) return;
    still ??= document.createElement("canvas");
    still.width = c.width; still.height = c.height;
    still.getContext("2d")?.drawImage(c, 0, 0);
  };
  // A canvas is wiped when its size changes: turning the device while held needs a new picture.
  addEventListener("resize", () => page.real.setTimeout(() => { if (page.held && game?.redraw) { game.redraw(); keep(); } }, 50));
  let pausing = false;
  let selected: string | null = null;
  const pause = () => { if (page.held) return; if (game) pausing = true; else { page.hold(true); status(); } };
  const nextFrame = () => new Promise<void>((r) => { const off = page.after((ran) => { if (!ran) return; off(); r(); }); });
  let frames = 0, ms = 0, at = page.real.now();
  page.after((ran, end) => {
    if (ran && end) { const t = page.real.now(); frames++; ms += t - at; at = t; }
    if (page.held) keep();
    else if (pausing) { pausing = false; keep(); page.hold(true); status(); }
  });
  page.real.setInterval(() => {
    const t = page.real.now();
    if (link && game && !page.held) { const d = game.draws?.(); link.send({ type: "perf", fps: frames, ms: frames ? Math.round((ms / frames) * 10) / 10 : 0, ...(d === undefined ? {} : { draws: d }) }); }
    frames = 0; ms = 0; at = t;
  }, 1000);
  page.before(() => {
    engine.watch?.((what) => happened.note(what));
    if (game) return;
    game = engine.find();
    if (game) up(game);
  });
```

In `up(game)`, `forwardCapture` gets `onFrame: (cb) => page.after((ran) => ran && cb())`, `audio: () => page.streams()[0]`, and `snapshot`: the `still` while held, else the canvas right after the next frame.
The key sender focuses the canvas first when nothing has focus. The tree goes out once a second when it changed. Rects go out 10 times a second, all of them on an `edit=1` page and otherwise
only the selected thing's. With 3,000 extra meshes the linked game ran as fast as the plain one (29.3 against 32.5 ms a frame) [ran].

### The config reader, as it ran

```ts
/**
 * The numbers this game is tuned by, kept as files so a person can change them by hand while it runs.
 *
 * ```ts
 * import { content } from "./content-loader";
 * const player = content.config("player");          // player.tuning.json's values, kept current
 * content.onConfigChange((id) => rebuild(id));      // for values copied at boot
 * ```
 *
 * The game owns this folder: nothing here imports from outside it.
 */
import type { ConfigId } from "./core/config";
import { contentFromFiles } from "./core/content";
import type { Json, JsonObject } from "./core/json";
import { ContentStore, FILE_EVENT } from "./core/store";
import { tuningFor } from "./core/tuning";
const files = import.meta.glob(
  ["/**/*.tuning.json", "!**/node_modules/**", "!**/dist/**", "!**/public/**", "!**/.daichi/**"],
  { eager: true, import: "default" },
);
const store = new ContentStore(contentFromFiles(files as Record<string, Json>));
const tuning = tuningFor(store);
if (store.dev && typeof window !== "undefined")
  window.addEventListener(FILE_EVENT, (e) => {
    const d = (e as CustomEvent<{ file?: string; json?: Json | null }>).detail;
    if (d?.file) store.reload({ [d.file]: d.json ?? null });
  });
export const content = {
  config: <T extends JsonObject = JsonObject>(id: string): T => tuning.use(id as ConfigId) as unknown as T,
  onConfigChange: (fn: (id: string) => void): (() => void) => tuning.onChange(fn),
};
```

## 6. Scene view

| Level | Here | State |
|---|---|---|
| 1 list and picture | `scene.rootNodes`, `getChildren()`, `particleSystems`, GUI from `scene.textures` of class `AdvancedDynamicTexture` and `rootContainer.children` | [ran] |
| 2 click, read | GUI rects first (`_currentMeasure`), then `Pick(scene, x, y)`; position, rotation, scaling, material, visibility | [ran] |
| 3 change and save | live: set the property, `redraw()`. **Where to save is the question**, below | live [ran], saving not |
| 4 drag | `GizmoManager` has side effects. Load it only on a page opened with `edit=1`, never in the Game view | [think] |
| 5 one scene alone | a Scenario in `screens/` that builds only that scene | same files |

Private names used: `_currentMeasure`, `_host`, `_drawCalls`. All three exist in 9.40.0; read them with `?.` so a rename costs a rect, not the link.

**Where a scene lives on disk**

- **In code** (nearly every agent-made game): no file. Scene view shows and selects; "change this" goes to the agent with the thing's name and values. Don't write positions back into code.
- **glTF/GLB**: made in Blender. The file isn't ours to edit. Same as code.
- **Babylon.js Editor**: `assets/**/<name>.scene/` with `config.json` and folders `meshes/`, `lights/`, `cameras/`, `nodes/`, `materials`…, one JSON per thing [doc, CLI source]. It is the truth; the
  Editor writes it. `npm run generate` packs it to `public/scene/<name>.babylon`, which `loadScene` reads. Level 3 there: Daichi writes one value in one JSON file, runs `generate`, reloads. Not tried: how the
  Editor reacts to a file changed under it. Until that is tested, write only when the Editor isn't running.
- **`.babylon`**: one JSON, made by an exporter or by `SceneSerializer`. Never save a running scene over it: it would hold the game's mid-play state.

**First**: levels 1 and 2 on a Scenario (`edit=1` pauses 0.6 s after the Scenario settles [ran]). The stage (`SharedScene.tsx`, `onStage`) is Phaser only and stays so.

## 7. Everything an agent and a user can do

1. **New game**: the agent runs `npm create babylonjs` (it asks questions) or writes the few files itself; the skill has the smallest set. Daichi sees `@babylonjs/core` and links.
2. **Existing game**: opens as is. `daichi init` detects it. Panels are empty until the agent writes Scenarios and puts its objects on `window.game`.
3. **Set-ups**: section 3. A game in a workspace subfolder: open that subfolder; packages are found in parent folders. JavaScript and TypeScript both.
4. **Editor open too**: Play isn't affected. After a save there someone runs `npm run generate` and starts over: Vite doesn't reload the page for a changed file in `public/` [ran].
5. **Missing or other version**: 6, 7, 8 and 9 work. No `node_modules`: Vite doesn't start, as with Phaser. Two copies of Babylon: we follow the one whose `EngineStore` has an engine.
6. **First open**: Vite prepares Babylon once; 2 to 8 s here. Shader compiling delays the first full frame.
7. **Code edit**: a full reload, playing again after 0.7 s [ran]. The state is lost; the Scenario in the address comes back. Tuning files change live without a reload [ran].
8. **Doesn't compile**: Vite's own overlay on the page; fixing the file brings the link back [ran]. **Crash at boot**: error with its stack in the console [ran]. **Endless loop**: the page stops, `perf`
   stops, the socket stays open [ran]; the user restarts. Same as Phaser.
9. **Agent changes what the user looks at**: code reloads the page. A model, picture or sound in `public/` doesn't [ran]: start over to see it.
10. **Several agents, several games**: each game has its own server and port. Two agents editing one game share its reloads.
11. **Agent looks itself**: section 4, last part.
12. **Renames or deletes**: a Scenario file: Vite reloads, the list comes again. An open id that is gone: "no scenario" after 15 s. A config: the object stays with its last values until reload [think].
13. **30 s to load**: the client waits for the first frame without a limit, then starts the Scenario. "Starting the game…" shows until then. A game that draws its own loading screen counts as started, so the Scenario needs `until`.
14. **Engine late, twice, thrown away**: followed [ran].
15. **Another pick, the same again**: the old run stops at its next wait; one result comes back [ran].
16. **Throws**: `ok: false` and the error at once. **Hangs**: reload after 8 s, `until` gives up after 30 s with its text. **Unknown id**: 15 s [ran].
17. **Save, server, random**: the Scenario sets them itself (localStorage before it builds the level). `Math.random` is seeded in replays only.
18. **Pause in anything**: section 4. Pause while loading: downloads finish, nothing is drawn, Play goes on.
19. **Own pause, time scale, fixed step**: left alone; fixed step counts right [ran].
20. **Config read each frame / at boot / in a list; 60 a second**: live / `onConfigChange` / live, all on the same object [ran].
21. **Drag while the agent edits the file**: same shared code (`ContentStore` keeps the dragged value until let go). Undo and Reset are patches like any other.
22. **Action of 10 s, failing, loading a scene**: works under 30 s; the message shows [ran]; a new scene is followed.
23. **Several screens, turned, density**: [ran], safe areas not passed on.
24. **Touch, mouse, keyboard**: [ran]. **Gamepad**: read by polling, stops with the frames; not in takes [think]. **Pointer lock, text fields**: as in any web page in the frame. **Audio after a click**: AudioV2 waits for the first click by itself.
25. **Hidden view**: the browser stops frames but not timers. On return the first `getDeltaTime()` was the whole 3 s and the test game's mesh jumped [ran]. That is what a player gets too; the skill tells the agent to cap it.
26. **Daichi restarts**: reconnects, also while paused, with the change in section 10 [ran]. **Game restarts**: a new page, a new `hello`.
27. **Picture, clip, strip**: section 4.
28. **Side by side**: works, close but not equal.
29. **Server, multiplayer, login**: a held game stops talking and the server may drop it. Say so in the Scenario's description; nothing to build.
30. **Release**: web build is clean [ran]. Android, iOS and desktop wrap that same web build, as for Phaser.
31. **Daichi removed**: nothing imports it. `.daichi/` can be deleted; the config reader is the game's own code.

Special to Babylon:

32. **Inspector open** (`scene.debugLayer`, `ShowInspector`): it moves the canvas into its own layout; the engine is still found, rects are from the canvas. Not tried with it open [think].
33. **Missing side-effect import**: Babylon's stubs return nothing without a word. `SetMissingSideEffectWarningsEnabled(true)` from `@babylonjs/core/Misc/devTools` makes them warn in the console [ran]. In the skill.
34. **WebXR**: its frames come from the headset, so pause doesn't hold them. Test on the flat page.
35. **`engine.runRenderLoop` with several functions, or `scene.render()` from the game's own frame loop**: both go through `requestAnimationFrame`, both held.

## 8. The other tabs

| Tab | What differs |
|---|---|
| Animation, characters | Daichi's 2D rig isn't for Babylon. Characters are glTF with `AnimationGroup`s; the tab can't show them. The agent makes a Scenario that plays each group |
| Feel, UI | `.feel.json`, `.screen.json`, `.actor.json`, `theme.json` are not read in a Babylon game. Effects are code or a Node Particle file; screens are Babylon GUI or HTML over the canvas |
| Sound | files as today; play them with AudioV2 so `happened("sound:…")` sees them |
| Assets | `.glb`, `.gltf`, `.env`, `.ktx2`, `.babylon` belong in `public/`. Previews: whatever Daichi shows for a `.glb` today |
| Code, Studio, Retention, Releases | nothing. `retention` messages go out with the shared code [ran: the message arrives] |
| Testing | `daichi`'s play check and strips use `__daichiCheck`, which answers [ran]. Distances should read "units" as for Three.js (`crates/engine/src/show/mod.rs:394`) |
| Build | `crates/build/src/builder/web.rs` as is. Size: the test game's main file was 1.46 MB, 348 kB zipped |

## 9. What the agent is told

Draft for the `daichi-engine` skill of a Babylon.js game:

```md
---
name: daichi-engine
description: How this Babylon.js game works with Daichi (running it, where things live, Scenarios, numbers, Babylon's traps). Read before writing game code.
---
# This game is made with Babylon.js

Build it the way Babylon people do. Daichi shows the game and gives you Scenarios, Actions and live numbers.

## Run it
- `npm run dev` must be plain `vite` (no `&&`, no other tool), or Daichi can show the game but not talk to it.
- Set the port in `.daichi/project.json` `run.client` to the one Vite uses.
- `npm run build` makes `dist/`. Nothing of Daichi's goes in it.
- Use `Engine` or `WebGPUEngine` on a canvas in the page. In a worker (`OffscreenCanvas`) or with Babylon Lite, Daichi can't see the game.

## Where things live
| What | Where |
|---|---|
| start: engine, loop, resize | `src/main.ts` |
| each level or menu: a function that makes a `Scene` | `src/scenes/` |
| numbers to tune | `<id>.tuning.json` beside the code that uses them |
| models, textures, sounds | `public/` |
| Scenarios, Actions | `.daichi/scenarios/`, `.daichi/actions/` |

## Start file
~~~ts
const engine = new Engine(canvas, true, {}, true);      // true at the end: sharp on phones
let scene = await level1(engine);
engine.runRenderLoop(() => scene.render());
addEventListener("resize", () => engine.resize());
if (import.meta.env.DEV) (window as any).game = {       // what your Scenarios and Actions use
  get scene() { return scene; },
  async go(make: (e: Engine) => Promise<Scene>) { const next = await make(engine); scene.dispose(); scene = next; },
};
~~~
- One engine for the whole game. Change scenes, don't make a new engine.
- Dispose the old scene, or its loops, sounds and physics stay.
- Cap the frame time, or things jump when the player comes back to the tab: `const dt = Math.min(engine.getDeltaTime(), 100) / 1000`.

## Imports
- Import from the exact file: `import { Scene } from "@babylonjs/core/scene"`. It keeps the build small.
- Some things only work after an import with no name. Without it they do **nothing, without an error**:

| You use | Import |
|---|---|
| `scene.pick`, `onPointerObservable` with a mesh | `@babylonjs/core/Culling/ray` |
| `scene.enablePhysics` | `@babylonjs/core/Physics/physicsEngineComponent` (**not** `Physics/v2/physicsEngineComponent` alone) |
| `scene.beginAnimation`, animation groups | `@babylonjs/core/Animations/animatable` |
| meshes without a material of their own | `@babylonjs/core/Materials/standardMaterial` |
| `createDefaultCamera`, `createDefaultEnvironment` | `@babylonjs/core/Helpers/sceneHelpers` |
| `.glb`, `.gltf` files | `@babylonjs/loaders/glTF` |

- To be told about a missing one: in dev, `SetMissingSideEffectWarningsEnabled(true)` from `@babylonjs/core/Misc/devTools`.
- Don't mix `babylonjs` and `@babylonjs/core` in one game.
- Havok says "failed to prepare wasm" in dev with Vite 6: add `optimizeDeps: { exclude: ["@babylonjs/havok"] }` to `vite.config.ts`. Vite 8 doesn't need it.

## Scenarios
~~~ts
// .daichi/scenarios/gameplay/door.scenario.ts
export const name = "The door opens";
export async function run(game: any, daichi: any) {
  await daichi.until(() => game.game?.scene, "the level");
  await game.game.go(level1);
  game.game.openDoor();
  await daichi.settled();
}
~~~
- `game` is `{ engine, scene, scenes, camera, game }`. `game.game` is your `window.game`.
- `settled()` waits for loading, animations that end, and particles with a `targetStopDuration`. Not for physics, timers or movement in your own code: use `until`.
- `tap(x)` takes a mesh, a GUI control, a `Vector3` or `{ x, y }`. Between two taps on the same thing: `await daichi.frames(30)`, or Babylon sees a double tap.
- `happened("sound:<name>")` hears AudioV2 sounds (`CreateSoundAsync("jump", …)` is `sound:jump`).

## Numbers
Run `daichi content add` once, then:
~~~ts
import { content } from "./content-loader";
const player = content.config("player");      // player.tuning.json; read player.speed when you use it
content.onConfigChange((id) => { if (id === "player") body.setMassProperties({ mass: player.mass }); });
~~~
Numbers copied once (mass, pool size, `speedRatio`) need `onConfigChange`. The rest is live by itself.
`.scene.json`, `.actor.json`, `.screen.json` and `.feel.json` are not for this engine.

## UI, sound, characters
- UI: Babylon GUI (`@babylonjs/gui/2D/…`) or HTML over the canvas. Give controls names; they show in Daichi's list.
- Sound: AudioV2 (`CreateAudioEngineAsync`). It starts at the player's first click by itself.
- Characters: `.glb` with animations; play them with `AnimationGroup`. Name your meshes and groups.
- The scene is code: when the user picks a thing in Daichi and asks for a change, find it by its name in `src/scenes/`.
```

## 10. Changes in Daichi, file by file

| File | Change | Phaser |
|---|---|---|
| `runtime/src/link/clock.page.js`, `runtime/src/link/web.ts`, `runtime/src/link/client.babylon.ts`, `runtime/src/web/babylon.ts`, `runtime/src/loader.web.ts` | new, section 5. `build.rs` packs everything under `runtime/src` except `*.test.ts`, so the `.js` file comes along | never loaded by a Phaser page |
| `runtime/src/link/virtual.d.ts` | declare `virtual:daichi-babylon` | types only |
| `runtime/src/vite/link.ts` | `engineOf` returns `"babylon"` when `package.json` has `@babylonjs/core` or `babylonjs` and neither `phaser` nor `three`, or when none is there and `project.json` says `engine: "babylon"`. `clientFile`: `client.babylon.ts`. `resolveId`/`load`: the virtual module. `config()`: `optimizeDeps.include`. `transformIndexHtml`: the clock as an inline script before the client | every new branch sits behind `engineOf(root) === "babylon"`; the Phaser and Three.js answers don't change. A test pins them |
| `crates/engine/src/runtime-vite.js` | made again by `npm run build:lint -w @daichi/runtime` | generated from the above |
| `runtime/src/core/real.ts` (new), `runtime/src/core/link.ts`, `runtime/src/core/recorder.ts` | Daichi's own timers and clock go through `real.after/every/stop/frame/now`, which use `globalThis.__daichiReal` when it is there and the page's functions otherwise. `Link` gets `again?: () => void`, called when a socket opens a second time | `__daichiReal` doesn't exist on a Phaser page, so the same functions are called at the same moments. These two files aren't in the loader games ship. **Needs the owner of the shared part to agree** |
| `crates/project/src/config.rs`, `init.rs` | `Engine::Babylon`, label "Babylon.js"; `detect_engine` after `three` | new value only |
| `crates/cli/src/main.rs` (`init`) | accept `babylon` | |
| `apps/web/src/generated/Engine.ts`, `apps/web/src/app/Welcome.tsx:182` | `npm run gen:types`; the label | |
| `crates/engine/src/loader.rs` | `ENTRIES` gets `("babylon", "src/loader.web.ts")`; `engine_of` matches engine names against package names, so it needs `babylon` → `@babylonjs/core` or `babylonjs` | order kept: phaser, three, then this |
| `crates/engine/src/show/mod.rs:394` | "units" for Babylon too | |
| `sections/engines/babylon-skill.md` (new), `crates/engine/src/skills.rs` | the skill, given only to Babylon games (`GUIDES` goes to every game today, so it needs the engine pack's per-engine entry) | not listed for Phaser |
| `runtime/package.json` | `@babylonjs/core` as a dev dependency, for types | not installed in games |
| `sections/daichi-skill.md`, `CLAUDE.md`, `CONTRIBUTING.md` | name Babylon.js beside Phaser and Three.js, once it works | |

Not touched: `runtime/src/phaser/*`, `runtime/src/editor/phaser.ts`, `runtime/src/link/client.ts`, `client.three.ts`, `apps/web/src/stage/main.ts`.

## 11. Steps

Each is useful alone. "Test game" is a small one with an animation, Havok, particles, a GUI button, an AudioV2 sound, a `setInterval` and a tuning file.

1. **A Babylon game plays, pauses and shows its console.** Clock, `web.ts` with `hello`, transport, console, `perf`, pictures; `babylon.ts` with `find` and `watch`; the plugin. *See:* open the official starter in Daichi; it
   leaves "Starting the game…"; Pause freezes music and movement; 0.25× is slow; turn the device while paused and the picture stays. Then open a Phaser and a Three.js game: the page source has the same single Daichi script as before.
2. **`Engine::Babylon`** in Rust, `init`, the label, types; `engineOf` reads `project.json`. *See:* a CDN-only game marked `babylon` links.
3. **Daichi's own timers** (`core/real.ts`, `Link.again`). *See:* pause, restart Daichi, the game is listed as paused again and Play works. Run every runtime test, and pause, restart and record a Phaser game by hand.
4. **Scenarios, Actions, Events.** `run`'s `game`, `busy`, `point`, key focus. *See:* pick a Scenario fresh and with quick jump, twice in a row; one that throws; `tap` on a mesh and on a GUI button.
5. **Configs**: `loader.web.ts` and `daichi content add`. *See:* drag a number and watch the mesh speed up; Reset; add to a list; save while paused; `vite build` still works.
6. **The skill.** *See:* a fake agent's folder has `daichi-engine`, a Phaser game's doesn't.
7. **Scene view 1 and 2** on a Scenario. *See:* list, outlines, click a mesh and a button. Also 3,000 meshes.
8. **What wasn't tried**: WebGPU on a real graphics card, H.264 clips, phones, `react-babylonjs`, the Inspector open, side by side in the app, frame by frame with the real command.
9. **Editor projects**: read `.scene/` folders, then write one value, with the Editor closed. Needs its own small plan after reading a real project.

A unit test worth having: the clock in a fake page (timers fire in order in a step; a frame cancelled by an earlier one doesn't run; `clearTimeout` of an unknown id reaches the browser).

## 12. Risks and open questions

- **The clock replaces page functions before everything else.** That is the biggest risk: a library that keeps the browser's own timers, or compares `event.timeStamp` with `performance.now()`, sees two clocks after a pause. Babylon itself was fine.
  It only touches pages Daichi opens with this client.
- A game page whose own Content-Security-Policy forbids inline scripts blocks the clock, and the client then has nothing to hold [think]. If one turns up, let the plugin serve the clock as a classic `<script src>`.
- Pause pressed while the view is hidden takes effect when it shows again, since the browser draws no frames till then [think].
- `new Date()` runs on while held. Games that count a cooldown with it will see time pass.
- After "on" from a pause, `Date.now()` stays behind the real time by the length of the pause until the page reloads. A login token check would see an old time.
- WebGPU isn't proven (section 2). The copy for pictures uses `drawImage(canvas)` right after the frame, which the spec allows [think].
- Private Babylon names may change; the link then loses rects for GUI or draw calls, nothing else.
- Not tried: Daichi's own app and daemon, Windows and macOS, Firefox and Safari, real phones, WebXR, Babylon Editor projects, React wrappers, two WebGL engines drawing at the same time (we show the newest).
- Babylon Lite is young and changes fast. Look again when games are made with it.

## 13. What I need from the shared part

1. **One web client for Babylon.js, PixiJS and PlayCanvas**: `runtime/src/link/web.ts` with the `WebEngine`/`WebGame` parts of section 5, and one file per engine in `runtime/src/web/`. The clock belongs to it: it knows no
   engine. Phaser and Three.js keep their own clients.
2. **`core/link.ts` and `core/recorder.ts` on Daichi's own timers** (section 10). Without it a held page can't reconnect, `SWITCH_MS` stops while paused, and a clip's times follow slow motion.
3. **`engineOf` reads `engine` from `project.json`** when `package.json` names no engine, and `daichiLink` can put an inline script before the client.
4. `can` for Babylon: everything in the README's list except `safe`, `move`, `open`; `set` only when step 9 is done.
5. A plain note in the Game view when a page is up but no link came after a while ("the game runs, Daichi can't talk to it"). It covers Next.js, webpack, workers and Babylon Lite.

**Corrections to the README**

- Line 86: a clip on a machine without H.264 comes as `record-piece` and `record-end` (`runtime/src/core/capture.ts:206`, `:211`), missing from the list.
- Lines 55–57: with neither engine, the Phaser client fails but **the game itself runs**; only the link is dead [ran].
- Lines 129–131: `client.three.ts` holds frames but has no speed. `timescale` reaches only Daichi's own loop (`runtime/src/three/devlink.ts`), so by reading, Speed does nothing in a plain Three.js game. Its held
  `requestAnimationFrame` returns 0 and can't be cancelled, which gave Babylon extra loops [ran]. New clients shouldn't copy it.
- Lines 105–106: the 5 s and 8 s are for a Scenario picked in a running game. One in the page's address waits 15 s (`OPEN_MS`, `runtime/src/core/runtime.ts:182`).
- Line 163 on: say that "connected" is what the app shows as running (`useRunState`, `apps/web/src/areas/play/RunState.tsx`), so a client must connect only when it can answer.
