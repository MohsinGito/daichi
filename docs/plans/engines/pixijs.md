# PixiJS in Daichi

23 December 2026 · plan only, nothing here is built in Daichi. It builds on [README.md](README.md).
A working prototype of the hard parts was run against small PixiJS games and PixiJS's own game template; the code that
worked is in this file.

> **Built since, in another way**: [phase 10 of the plan](refactor.md#phase-10-pixijs) says how, and what works.
>
> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.

## 1. In short

- **Play can work fully.** PixiJS is a web engine, so the game shows in the Game view like a Phaser one: Scenarios, Events,
  Actions, Configs, pause, step, speed, pictures, clips, console and old/new side by side.
- PixiJS only draws. It has no scenes, physics, tweens or sound of its own; each game picks those. So Daichi pauses and slows the
  **page's clock**, not PixiJS. That covers every library at once.
- The official PixiJS starter game ran in the prototype with no change to its code.
- **Scene view:** pick a thing in a paused Scenario and read its numbers works. Changing a number by hand and saving it into the
  game's code was proved to be possible, as a later step. No drag-and-drop scene files at first; the agent builds in code.
- Daichi's 2D characters draw in PixiJS exactly as they do in Daichi. Proved with a character from the demo.
- **Won't work at first:** games that draw from a web worker, and games not run by Vite (they show, but unlinked).
- Difficulty: medium. No Phaser file changes. Most of the work is one shared "web game" part Babylon.js and PlayCanvas can use too.

## 2. What we checked

"Prototype" means our link client in a copy of Daichi's runtime, a mock Daichi server, Chrome 156 headless, Vite 8.4.5.

| Fact | How sure | Version | Where |
|---|---|---|---|
| Stable is 8.24.0 (18 December 2026), MIT. The last v7 is 7.4.3 | [doc] | npm | npm registry; [release](https://github.com/pixijs/pixijs/releases/tag/v8.24.0) |
| `globalThis.__PIXI_APP_INIT__(app, version)` and `__PIXI_RENDERER_INIT__(renderer, version)` are called for each app and renderer | [ran] | 8.24.0 | [source](https://unpkg.com/pixi.js@8.24.0/lib/utils/global/globalHooks.mjs) |
| Those hooks are in 8.2.0 and later; not in 8.0.0, 8.0.5, 8.1.0 or v7 | [doc] | files at those versions | same path at each version |
| Without the hooks, `extensions.add({ type: "application", name, ref: { init, destroy } })` before the app starts gives the same moment | [ran] | 7.4.3, 8.1.0 | prototype |
| At `__PIXI_APP_INIT__` the app has `renderer`, `stage` and a running `ticker`, but no game objects and no loaded assets yet | [ran] | 8.24.0 | prototype |
| Each app has its own ticker unless `sharedTicker: true` | [doc] | 8.24.0 | source, `TickerPlugin`; the docs' [Ticker page](https://pixijs.com/8.x/guides/components/ticker) says the opposite, the [plugin page](https://pixijs.com/8.x/guides/components/application/ticker-plugin) agrees with the source |
| `AnimatedSprite` runs on `Ticker.shared`, so `app.ticker.stop()` does not stop it | [doc] | 8.24.0 | `skills/pixijs/SKILL.md` inside the npm package |
| The shared page clock (section 5) freezes ticker, GSAP, AnimatedSprite, Matter.js, timers and sound exactly; step moves one frame | [ran] | gsap 3.15.1, matter-js 0.20.0, @pixi/sound 6.2.0, howler 2.2.4 | prototype |
| CSS animations stop and go on; a turned device while paused redraws; code that doesn't compile reaches the console panel | [ran] | 8.24.0, Vite 8.4.5 | prototype |
| At 0.25×, 0.5×, 1×, 2×, 4×: Matter.js ran 15, 30, 60, 121, 240 steps a second, and so did a hand-written fixed step | [ran] | same | prototype. After a speed change Matter's runner needs about 100 frames to settle |
| Today a PixiJS game gets the Phaser client: the game runs, the console says it can't resolve `phaser`, and **no link ever opens** | [ran] | 8.24.0 | Daichi's current plugin |
| Reading `container.name` in v8 logs a warning on the game's console; use `label` | [ran] | 8.24.0 | prototype |
| A mask has empty bounds; `effects[].containsPoint(point, hitTest)` says whether it hides a point | [ran] | 8.24.0 | prototype |
| `renderer.events.rootBoundary.hitTest` finds only interactive objects, so picking needs its own walk | [doc] | 8.24.0 | source, `EventBoundary` |
| `RenderLayer` changes draw order, not the parent. Its objects are in `renderLayerChildren` | [doc] | 8.24.0 | [guide](https://pixijs.com/8.x/guides/concepts/render-layers), source |
| Capture by drawing and reading the canvas in the same task works on WebGL and WebGPU, running or paused | [ran] | 8.24.0 | prototype. WebGPU on Chrome's software adapter only |
| Mesh drawing of a Daichi character differs from Daichi's own renderer by under 1 of 255 on average, no pixel far off | [ran] | 8.24.0, WebGL and WebGPU | five poses, with tint, four blends and a clip |
| The canvas renderer (last fallback) doesn't draw `Mesh` or filters, and doesn't call the renderer hook (the app hook still fires) | [doc] | 8.24.0 | the package's skill file; source |
| `vite build` of the linked game has nothing of Daichi's in it, and is byte for byte the same with `.daichi/` gone | [ran] | Vite 8.4.5 | prototype |
| `npm create pixi.js@latest` makes projects. The game, `bundler-vite` and `framework-react` templates have `"dev": "vite"` | [doc] | create-pixi.js 2.0.0 | read in the package; [docs](https://pixijs.io/create-pixi/) |
| All its Vite templates set `server.open: true` in their Vite config | [doc] | same | read in the package. Daichi doesn't turn it off today |
| Hand edits of `new Sprite({ … })` and `x.position.set(…)` in game code work with about 70 more lines in `sites.rs` | [ran] | scratch copy of `crates/index` | its own site tests still pass |
| GSAP is free for commercial games, under its own licence | [doc] | 3.15.1 | [licence](https://gsap.com/community/standard-license/) |

## 3. How games in PixiJS are made

| Kind of project | How to recognise it | Support |
|---|---|---|
| Vite + `pixi.js` 8.2 or later, `new Application()` (agents' usual choice; the official `starter-web`, `bundler-vite`) | `pixi.js` in `package.json`, no `phaser`, no `three`; dev script is plain `vite` | **First** [ran] |
| `autoDetectRenderer()` with no `Application` | same | First [ran]. The stage is `renderer.lastObjectRendered` |
| `@pixi/react` 9 (React 19) | same, plus `@pixi/react` | First [ran], StrictMode too |
| Several apps on one page, or an app destroyed and made again | same | First [ran]. Daichi follows the biggest canvas in the page |
| PixiJS 7, 8.0, 8.1 | version in `node_modules/pixi.js/package.json` | First [ran], through the extension |
| PixiJS from a CDN in a classic `<script>`, page served by Vite | PixiJS not in `package.json`, so `engineOf` can't see it | Works once `pixi.js` is listed in `package.json`, even if the page keeps the CDN copy [ran] |
| PixiJS 3D (`@pixi/3d`), in the official templates | extra dependency; it doesn't use Three.js | Plays [ran]. Only its `View3D` shows in the list, not what's inside |
| `three` and `pixi.js` together | both listed | Counts as Three.js, as today |
| webpack, esbuild, Parcel, `http-server` templates | dev script isn't plain `vite` | Shows, unlinked. The agent moves it to Vite if the user wants the panels |
| Dev script with `&&` or a pipe (`npm run assets && vite`) | `dev_command` returns nothing | Unlinked today, for every engine. Put the asset step in a Vite plugin |
| PixiJS drawing in a Web Worker (`OffscreenCanvas`) | `new Worker` with `pixi.js` inside | Picture and console only [ran]: no pause, no list. The guide tells the agent not to |

A workspace with the game in a subfolder works as today: open the subfolder as the project. `dev_command` finds Vite in a parent
`node_modules`.

What Daichi can rely on: a canvas, a renderer, a tree of containers, and the browser's own clock. What it can't know, and the
agent must give it: which screen the game is on, how to start a level, what "ready" means. The game sets **`window.game`** (dev only),
and Scenarios use it.

## 4. Play, piece by piece

### Start, ready, stop

- **Today:** Daichi runs the dev server, waits for the port, loads the page; `hello` ends "Starting the game…".
- **Here:** the same. `engineOf` returns `pixi`, so `client.pixi.ts` is injected first in `<head>`. It sends `hello` at once, before the
  game's code, so a crash at boot shows in the console panel. When the first renderer appears it sends `hello` again with the version
  and connects the rest, in a microtask so the game's own line after `init` runs first.
- **Goes wrong:** the template's `open: true` opens a browser window at every start. Fix in the shared part: `BROWSER=none` for the
  process Daichi starts. Vite reads it; `"none"` opens nothing ([doc], Vite 8.4.5 source).
- **Goes wrong:** the renderer exists **before** assets load. `run(game)` can start on an empty stage. We saw this fail. The guide tells the
  agent to begin with `daichi.until(...)`.
- **Test:** open the starter template; Play leaves "Starting the game…" and the list shows its objects.

### The picture

- The page in the frame, as today. `resizeTo: window` fills it. A fixed-size canvas scaled by CSS works too [ran, 720×1280 shown at 270×480].
- WebGL by default; `preference: "webgpu"` works too. HTML placed over the canvas shows, but isn't in captures of the canvas.

### Input

- The browser's own. PixiJS listens on the canvas (`pointerdown`), the document (`pointermove`) and the window (`pointerup`).
- While paused, real input must not reach the game: PixiJS's events are not on the ticker, so a click would still press a button. The page
  clock stops trusted events in a capture listener on `window` [ran]. Scripted input (`tap`, replays) isn't trusted, so it passes.
- Touch works [ran]. Gamepads are polled by the game's loop, so they stop with it [think]. Pointer lock is as in any frame today.

### Devices, turning, safe areas

- The frame's size is the device. With `resizeTo`, turning resizes the canvas [ran: 390×844 to 844×390, 2× density].
- **While paused** the size changes only at the next step or Play, because PixiJS waits for a frame (`queueResize`) [ran]. The client
  steps one frame, 50 ms after the window resizes while held [ran]. **Test:** pause, turn, the picture fills the frame.
- Safe area: nothing in PixiJS. The game reads `env(safe-area-inset-*)`. Daichi's `?safe=` has no reader in a PixiJS game, so `safe` is not in
  `can` at first. The guide tells the agent to read `?safe=` in Daichi and the CSS values in builds.

### Mute

As today: the frame mutes. Nothing to add.

### Pause, step, speed

Daichi replaces the page's clock before any library loads (`page.ts`, section 5). GSAP keeps its own copy of `Date.now` when it loads, so
the client has to come first; it does.

| What | Stops | How |
|---|---|---|
| `app.ticker`, `Ticker.shared`, `Ticker.system`, `onRender` | yes [ran] | `requestAnimationFrame` |
| GSAP, tween.js, Matter `Runner`, any own loop | yes [ran: GSAP, Matter] | same, and the clock |
| Rapier, Planck, Box2D | yes [think] | they move only when the game's loop steps them |
| `setTimeout`, `setInterval` | yes [ran] | held, then armed again with the time that was left |
| Waits built on those (`await delay(500)`) | yes [ran] | same |
| Promises for loading (`Assets.load`, `fetch`) | **no** | loading goes on; its first frame shows after Play or a step |
| Web Audio (`@pixi/sound`, Howler) | yes [ran] | `AudioContext.suspend()`, then `resume()`, exact position |
| `<audio>`, `<video>`, Howler `html5: true` | yes [ran] for audio | `pause()` and `play()` |
| CSS animations over the canvas | yes [ran] | `document.getAnimations()` |
| Particles | yes | they are drawn by the loop |
| Web Workers, WebSocket messages | **no** | said in the guide |
| Timers the game starts from a promise that ends while held | **no** | they can't be told from the page's own (Vite's reload) |

- **Goes wrong:** a page reload starts at 1×, while Daichi's Speed menu still shows 0.25×. Daichi sends the speed only when the menu changes (`GameView.tsx`), in every engine. See section 13.
- **Step:** only while paused, as in Phaser. It runs the timers due in the next 1/60 s in order, then one frame.
- **Speed:** timers and the clock are scaled. Below 1× each frame covers less time. Above 1× the page runs **more frames of the usual
  length** (up to 8 for each real one), so clamps (`minFPS`) and fixed steps keep up. Sound keeps its normal pitch and speed.
- **Why not `ticker.speed` or `gsap.globalTimeline.timeScale()`:** each covers one library, neither covers `deltaMS`, timers or physics, and
  the game may use them itself for a freeze or slow motion. With the page clock the game's own time scale still works on top.
- **Compared with `client.three.ts`:** it holds frames, clock and sound, but not timers, has no step of its own for a plain game, and Speed
  doesn't reach a plain game's own loop. PixiJS needs the fuller version. Don't change the Three one now.
- **Test:** a game with a ticker counter, a GSAP tween, a Matter ball, a 100 ms interval and music. Pause 1.5 s: nothing moves. Six steps: exactly
  six ticks and 100 ms. 0.25× and 4×: counters change by that factor.

### Start over

Reload the page, as today (`reload-page`). `restart-scene` isn't answered: PixiJS has no scenes, and nothing in Daichi sends it.

### Scenarios on a fresh start

- **Today:** the page reloads with `?scenario=<id>&inputs=…`; the client registers the files and runs the one named.
- **Here:** unchanged, through `registerScenarios`. `run(game, daichi, inputs)` gets
  `game = { app, stage, renderer, game }`, all getters: they always give the current app, and `game.game` is `window.game`.
  `app` is missing in a game that uses `autoDetectRenderer`.
- 0.6 s after `run` ends the picture is sent (`scenario-shot`).
- **Goes wrong:** the assets take 30 s. `until` waits 30 s by default; pass `{ timeout }` for longer.
- **Goes wrong:** `run` never ends on a fresh page. Daichi never hears `scenario-done` [ran, 30 s]. That is the shared core, in every engine.
- **Goes wrong:** no such id. `ok: false` after about 20 s [ran].
- **Test:** a Scenario with inputs coins = 7 that taps the Buy button ends at 8 and answers `ok: true` [ran, 1.8 s from page load].

### Quick jump

- With `quickJump = true` the running game gets `play` and then `scenario`. It worked in 81 ms in our small game, and in 1.1 s in the template,
  most of it the jump itself [ran].
- PixiJS has no `scene.start`, so the game needs one function that clears and builds a situation (`game.goto("fight", { hp: 100 })`). Without one, don't set
  `quickJump`; the reload is always clean.
- `run` throws or takes over 8 s: the page reloads on that Scenario. Two quick picks: only the last one reports [ran].

### Chapters

As today: `<id>.<chapter>` is a Scenario of its own [ran].

### The toolkit

| Tool | Here |
|---|---|
| `until`, `frames`, `press`, `step` | unchanged; they use the page's frames and clock, so they obey pause and speed |
| `settled` | waits while a GSAP tween with an end is active (none of its parents repeats forever), or a visible non-looping `AnimatedSprite` plays. Waited 732 ms for a 0.7 s tween beside an endless one [ran]. Own tweens and tween.js aren't seen: wait on the game's state |
| `happened` | `sound:<file name without ending>`, for Web Audio and media, found by following the file's bytes to the sound that starts. `@pixi/sound`, Howler (both modes) [ran]. Sound sprites give the sheet's name |
| `tap(object)` | the middle of `getBounds()` × `renderer.resolution` gives canvas pixels, which the kit maps to the page. Right with 2× density and a CSS-scaled canvas [ran]; pressed an `@pixi/ui` `FancyButton` [ran] |
| `tap(x, y)` | canvas pixels, as documented: screen units × resolution |

### Events and Actions

Unchanged: `registerActions`, `registerScenarios`. Running, failing and unknown ones answered right [ran]. `run(game, …)` gets the same `game`.
Actions run while paused too, but anything they wait for that needs frames waits for Play.

### Configs

- **Today:** `patch {file, ops}` changes one object per file in place.
- **Here:** `import { content } from "./content-loader"; const t = content.config("player")`. This needs a **numbers-only loader**, `loader.web.ts`,
  about 30 lines on top of core files that already exist (section 5). No drawing code, no engine import.
- Live change, nested values and list items keep the same objects, so a value read each frame follows the slider [ran]. 120 changes in a second all
  arrived [ran]. An agent's save of the file updates the game without a reload [ran].
- **Plain `import tuning from "./player.tuning.json"` doesn't update live** [ran]. The guide says to use the loader.
- Values copied at boot (`new Sprite({ scale: t.scale })`, a pool size): the game listens with `content.onConfigChange((id) => …)`, or the knob says `apply: "scene"`.
- Draft, Save, Reset, Undo: in Daichi and the core, the same for every engine.
- **Test:** drag a speed slider while the game moves; change a number inside a list; Reset.

### Watches

As today: `probes.watch` values, 4 times a second. A plain PixiJS game has no way to register one, so `watch` isn't in
`can` and the panel is hidden.

### Moments

No PixiJS player for `*.feel.json` at first, so `moment` isn't in `can`. The agent writes effects as code (GSAP, particles, filters) and puts their numbers in tuning files.
A Scenario still marks the beat with `daichi.step("moment", "Coin burst")`. A `loader.pixi.ts` with `feel` is a later step, only if games ask for it
(Three's is 473 lines).

### Console, errors, speed numbers

- `captureConsole` as today. Errors inside a frame go through `reportError`, so they show and the game goes on.
- Compile errors: Vite's red overlay shows in the frame, and the client sends the same text as an `error` [ran, both when code breaks while the game is open and when it is opened broken].
  Listening to `vite:error` alone is not enough: the game's module often fails before our listener exists, so the client also reads an overlay that is already up (section 5).
- `perf` once a second: frames drawn (`renderer.runners.postrender`), ms, memory. No draw count: PixiJS doesn't publish one.

### Pictures and clips

- `capture`: `renderer.render({ container: stage })` (v7: `renderer.render(stage)`), then `canvas.toDataURL()` in the same task. No `preserveDrawingBuffer` needed.
- `record`: `forwardCapture` with frames from `postrender`. Worked through its `MediaRecorder` path [ran]; the WebCodecs path wasn't seen in headless Chrome.
- A clip recorded in slow motion is stamped with the game's clock (`recorder.ts` uses `performance.now()`), so it plays at normal speed. See section 13.
- Not `renderer.extract`: it draws the scene again to a texture, without the background and anything drawn outside the stage.

### Frame by frame

`daichi show` replaces the page's clock itself. The prototype ran under `crates/engine/src/show/clock.js`: `__daichiCheck` was ready, the
Scenario ran, 56–60 frames were stepped, `sound:coin` was noted [ran]. **Two runs weren't picture-identical**, because files load in real time while
the clock is stepped. Compare frames from the end of `run`, not from its start.

### Old and new side by side

`take` and `replay` are page-level and seeded `Math.random` [ran: a recorded tap replayed, coins 500 to 502]. PixiJS uses no random numbers for drawing.

### Reconnecting

The socket comes back by itself, but `hello`, the Scenario list and `status` aren't sent again [ran]: after Daichi restarts, the panels stay empty until the page
reloads. That's the shared `Link` in every engine; see section 13.

### Several copies at once

Each frame is its own page with its own `session`. Nothing is shared. Browsers allow about 16 WebGL contexts [think]; a Devices grid stays under that.

### How the agent runs and sees the game

Its own browser (Playwright with the system Chrome) on the port from `daichi run list`, `?scenario=<id>` in the URL, and `daichi show`. `window.game` is there to read state.

## 5. The add-on

Nothing is added to the game. Daichi writes its runtime copy to `.daichi/local/link/runtime/` (`ensure_link`, renewed when Daichi changes; `build.rs`
embeds every file under `runtime/src`) and starts Vite with its own config around the game's. Only `src/content-loader/` is in the game, put there by
`daichi content add`; it is the game's own code.

| File in `runtime/src` | What | Lines |
|---|---|---|
| `link/page.ts` | clock, timers, sound, input: hold, step, speed, sound names. Any web engine | 270 |
| `link/web.ts` | all of Play's wiring for a web engine that isn't Phaser or Three. Any web engine | 200 |
| `link/client.pixi.ts` | finds PixiJS's apps; list, boxes, pick, props, tap, settled | 270 |
| `loader.web.ts` | numbers from `*.tuning.json`. Any web engine | 30 |

**Out of release builds:** `daichiLink()` has `apply: "serve"`, so `vite build` never sees it. Proved: no `__daichi`, `daichiLink`, `.scenario`, `runtime/src`, or action
ids in `dist/`; the build is identical with `.daichi/` moved away; the built game ran with no Daichi global. `__PIXI_APP_INIT__` is in every PixiJS build: that is PixiJS's own.

### The plugin (`runtime/src/vite/link.ts`)

`engineOf` adds `"pixi"` when `pixi.js` is listed and neither `phaser` nor `three` is; `clientFile("pixi")` is `client.pixi.ts`. For `pixi` only, two more things:

```ts
// 1. Before the module script: a classic script's app starts before modules run, so remember it. (injectTo: "head-prepend")
(()=>{const q=globalThis.__daichiPixi=[];for(const k of["APP","RENDERER"])globalThis["__PIXI_"+k+"_INIT__"]=(o,v)=>q.push([k,o,v])})()

// 2. "virtual:daichi-libs": the game's own copies of the libraries the client looks at (Vite gives the same copy the game imports).
//    with gsap in package.json:
import gsap from "gsap"; globalThis.__daichiGsap = gsap;
//    with PixiJS before 8.2 (version from node_modules/pixi.js/package.json):
import { extensions, VERSION } from "pixi.js";
extensions.add({ type: "application", name: "daichi",
  ref: { init() { globalThis.__PIXI_APP_INIT__?.(this, VERSION); }, destroy() {} } });
```

The client must not import `pixi.js` in the normal case: the hooks give the objects however the game loads PixiJS (npm, CDN, two copies).

### `link/page.ts` (this exact text ran under Vite; `tsc` and Biome may still want types in place of `any`)

```ts
import { happened } from "../core/take";
const w = window;
export const real = {
  raf: w.requestAnimationFrame.bind(w), setTimeout: w.setTimeout.bind(w), clearTimeout: w.clearTimeout.bind(w),
  setInterval: w.setInterval.bind(w), clearInterval: w.clearInterval.bind(w),
  now: performance.now.bind(performance), date: Date.now.bind(Date),
};
let speed = 1, held = false, stepping = false;
let base = real.now(), at = base;                 // game time `at` was the time at the real moment `base`
let inFrame: { t: number; r: number } | undefined; // a frame drawn for another moment (a step, a fast sub-frame)
const timeAt = (r: number) => (held ? at : at + Math.max(0, r - base) * speed);
const now = () => {
  if (inFrame) return inFrame.t + real.now() - inFrame.r;
  if (held) at += 0.005;                           // creeps, so code that loops until the clock moves still ends
  return timeAt(real.now());
};
const mark = () => { at = timeAt(real.now()); base = real.now(); };
const dateFrom = real.date() - base;
performance.now = now;
Date.now = () => Math.round(dateFrom + now());

// --- frames (ids start high so they never meet a real one's) ---
let next = 2 ** 30, asked = false, last = at;
let frames = new Map<number, FrameRequestCallback>();
const draw = (t: number, own: boolean) => {
  const due = [...frames.values()];
  frames = new Map();
  if (own) inFrame = { t, r: real.now() };
  for (const cb of due) try { cb(t); } catch (e) { reportError(e); }
  inFrame = undefined; last = t;
};
const ask = () => {
  if (asked || held || frames.size === 0) return;
  asked = true;
  real.raf((r) => {
    asked = false;
    if (held) return;
    const to = Math.max(last, timeAt(r)), from = last;
    const n = Math.min(8, Math.max(1, Math.round(speed))); // faster = more frames of the usual length
    for (let i = 1; i <= n && !held; i++) draw(i === n ? to : from + ((to - from) * i) / n, n > 1);
    ask();
  });
};
w.requestAnimationFrame = (cb) => { const id = ++next; frames.set(id, cb); ask(); return id; };
w.cancelAnimationFrame = (id) => void frames.delete(id);

// --- timers ---
interface Timer { run: () => void; due: number; every: number | undefined; handle?: ReturnType<typeof real.setTimeout> }
const timers = new Map<number, Timer>();
const arm = (id: number, t: Timer) => { t.handle = real.setTimeout(() => fire(id, t), Math.max(0, (t.due - timeAt(real.now())) / speed)); };
const fire = (id: number, t: Timer) => {
  if (timers.get(id) !== t) return;
  if (t.every === undefined) timers.delete(id);
  else { t.due = Math.max(t.due + t.every, timeAt(real.now())); if (!held) arm(id, t); }
  t.run();
};
const timer = (fn: unknown, ms: unknown, args: unknown[], repeat: boolean): number => {
  const delay = Math.max(0, Number(ms) || 0);
  // Set while held and not stepping: the page's own (Vite's reload, the link's reconnect). It keeps real time.
  if (typeof fn !== "function" || (held && !stepping))
    return (repeat ? real.setInterval : real.setTimeout)(fn as () => void, delay, ...args) as never;
  const id = ++next;
  const t: Timer = { run: () => fn(...args), due: now() + delay, every: repeat ? Math.max(1, delay) : undefined };
  timers.set(id, t);
  if (!held) arm(id, t);
  return id;
};
w.setTimeout = ((f: unknown, ms?: unknown, ...a: unknown[]) => timer(f, ms, a, false)) as never;
w.setInterval = ((f: unknown, ms?: unknown, ...a: unknown[]) => timer(f, ms, a, true)) as never;
w.clearTimeout = w.clearInterval = ((id?: number) => {
  const t = timers.get(id as number);
  if (!t) return real.clearTimeout(id);
  timers.delete(id as number); real.clearTimeout(t.handle);
}) as never;

// --- sound: hold what plays; note its file's name when it starts ---
const contexts = new Set<AudioContext>(), media = new Set<HTMLMediaElement>(), files = new WeakMap<object, string>();
const Real = w.AudioContext;
if (Real) w.AudioContext = (w as never as { webkitAudioContext: unknown }).webkitAudioContext =
  class extends Real { constructor(o?: AudioContextOptions) { super(o); contexts.add(this); } } as never;
const nameOf = (url: string) => decodeURIComponent(url.split(/[?#]/)[0]?.split("/").pop() ?? "").replace(/\.[^.]*$/, "");
type Around = (self: any, args: any[], call: () => any) => unknown;
function wrap(proto: object, name: string, around: Around) {
  const t = proto as Record<string, (...a: unknown[]) => unknown>, original = t[name];
  if (original) t[name] = function (this: unknown, ...a: unknown[]) { return around(this, a, () => original.apply(this, a)); };
}
wrap(Response.prototype, "arrayBuffer", (self, _a, call) => call().then((b) => (self.url && files.set(b, nameOf(self.url)), b)));
wrap(XMLHttpRequest.prototype, "send", (self, _a, call) => {
  if (self.responseType === "arraybuffer") self.addEventListener("readystatechange", () => {
    if (self.readyState === 4 && self.response) files.set(self.response, nameOf(self.responseURL)); });
  return call();
});
wrap(BaseAudioContext.prototype, "decodeAudioData", (_s, args, call) => {
  const name = files.get(args[0]), done = args[1];
  if (name && done) args[1] = (b) => { files.set(b, name); done(b); };       // the callback form (@pixi/sound, Howler)
  return call().then((b) => (name && files.set(b, name), b));
});
wrap(AudioBufferSourceNode.prototype, "start", (self, _a, call) => {
  const name = self.buffer && files.get(self.buffer);
  if (name) happened.note(`sound:${name}`);
  return call();
});
const realPlay = HTMLMediaElement.prototype.play;
wrap(HTMLMediaElement.prototype, "play", (self, _a, call) => {
  media.add(self);
  const name = nameOf(self.currentSrc || self.src);
  if (name) happened.note(`sound:${name}`);
  return call();
});
const quiet = () => {
  const cs = [...contexts].filter((c) => c.state === "running"), ms = [...media].filter((m) => !m.paused);
  const as = document.getAnimations().filter((a) => a.playState === "running");
  for (const c of cs) void c.suspend(); for (const m of ms) m.pause(); for (const a of as) a.pause();
  return () => { for (const c of cs) void c.resume(); for (const m of ms) void realPlay.call(m).catch(() => {}); for (const a of as) a.play(); };
};
let resume: (() => void) | undefined;

// --- input: a held game doesn't hear the player ---
for (const type of "pointerdown pointermove pointerup mousedown mousemove mouseup click dblclick touchstart touchmove touchend wheel contextmenu keydown keyup".split(" "))
  w.addEventListener(type, (e) => { if (held && e.isTrusted) e.stopImmediatePropagation(); }, { capture: true, passive: true });

export const page = {
  get held() { return held; }, get speed() { return speed; }, now,
  hold(on: boolean): void {
    if (on === held) return;
    mark(); held = on;
    if (on) { for (const t of timers.values()) real.clearTimeout(t.handle); resume = quiet(); return; }
    base = real.now();
    for (const [id, t] of timers) arm(id, t);
    resume?.(); ask();
  },
  step(ms = 1000 / 60): void {                      // timers that come due, in order, then one frame
    if (!held) return;
    stepping = true;
    const end = at + ms;
    for (;;) {
      let id = 0, t: Timer | undefined;
      for (const [k, v] of timers) if (v.due <= end && (!t || v.due < t.due)) [id, t] = [k, v];
      if (!t) break;
      at = Math.max(at, t.due);
      try { fire(id, t); } catch (e) { reportError(e); }
    }
    at = end; draw(at, true);
    real.setTimeout(() => { stepping = false; }, 0); // the frame's promises still count as the game's
  },
  setSpeed(s: number): void {
    mark(); speed = Math.max(0.05, s);
    if (!held) for (const [id, t] of timers) { real.clearTimeout(t.handle); arm(id, t); }
  },
};
```

### `link/web.ts`

The engine's file gives it this; the rest is the same calls `client.three.ts` and `three/devlink.ts` make today.

```ts
export interface WebEngine {
  id: string; can: string[];
  game: unknown;                                         // what a Scenario's run gets first
  canvas(): HTMLCanvasElement | undefined;
  draw(): void;                                          // draws now, in this task, so the canvas can be read
  onFrame(cb: () => void): () => void;                   // after each frame the game draws
  busy?(): boolean;                                      // something with an end still moves
  point?(target: unknown): { x: number; y: number } | undefined;      // an object's middle, canvas pixels
  tree?(): TreeNode[]; rects?(): Record<string, Rect>;   // boxes in the page's CSS pixels
  pick?(x: number, y: number): string | null; props?(id: string): CodeProps | undefined;
}
export function hello(id: string, version: string, can: string[]): void;  // as the page opens, then with the version
export function connectWeb(engine: WebEngine): DaichiRuntime;             // once the engine draws
```

`connectWeb`: `new DaichiRuntime(content)`, `forwardFiles`, `registerScenarios`, `registerActions`, `installCheck`, `forwardIssues`, `forwardProbes`,
`forwardRetention`, `forwardCapture`; then `patch`, `reload`, `reload-page`, `pick`, `select`; `pause` and `play` are `page.hold(on)`, `step` is `page.step()`, `timescale` is `page.setSpeed()`.
Things to get right:

- Send `tree` and `rects` right after a pause or a step. Not with `link.sendRects`: it waits for a frame, which a held page doesn't give. Use `link.send({ type: "rects", … })`.
- Use `real.*` for Daichi's own timers (`perf`, the 0.6 s before the picture). Otherwise they stop with the game.
- Compile errors, first thing in the file: `document.querySelector("vite-error-overlay")?.shadowRoot`, then the text of `.message` and `.file`; and `import.meta.hot?.on("vite:error", (e) => …e.err.message, e.err.loc)`.
- Waits inside the shared core (8 s for a quick jump, 15 s to open) now run on the game's clock, so at 0.25× they last four times as long. That is fine.
- `?edit=1` also means no sound (Phaser mutes there). Suspend each `AudioContext` as it is made and mute media [think]. **Test:** open a Scenario with music in Scene view: silence.
- `?edit=1` (Scene view of a Scenario): after the picture, hold, send the list, and send `status { paused: true, scenario }`. Scene view waits for exactly that [ran].

### `link/client.pixi.ts` (the parts that matter)

```ts
import "./page";                                  // first
import "virtual:daichi-libs";
import { deepStack, recordSite } from "../phaser/sites"; // engine-free; its only Phaser import is a type
const canvasOf = (r) => [r?.canvas, r?.view].find((c) => c instanceof HTMLCanvasElement);  // 8, 7
const main = () => /* of `renderers`, the one whose canvas is in the page and biggest */;
const stage = () => { const r = main(); return r && (apps.get(r)?.stage ?? r.lastObjectRendered); };

const seen = (r, version) => {
  if (renderers.has(r)) return;
  renderers.add(r);
  r.runners.postrender?.add({ postrender: () => { if (r === main()) for (const f of afterFrame) f(); } });
  r.runners.destroy?.add({ destroy: () => { renderers.delete(r); apps.delete(r); } });
  if (connected) return;
  connected = true;
  hello("pixi", version, engine.can);
  queueMicrotask(() => connectWeb(engine));       // the game's own code goes on first
};
const app = (a, v) => { if (!a.renderer) return; apps.set(a.renderer, a); if (a.stage) trace(a.stage); seen(a.renderer, v); };
hello("pixi", "", engine.can);
g.__PIXI_RENDERER_INIT__ = seen; g.__PIXI_APP_INIT__ = app;
for (const [kind, o, v] of g.__daichiPixi ?? []) (kind === "APP" ? app : seen)(o, v);

// Which line of the game put each object on screen: `src/main.ts:23:7`. 5000 adds cost 24–29 ms.
const trace = (stage) => {                        // once
  const proto = Object.getPrototypeOf(stage);     // Container.prototype: every object's
  for (const name of ["addChild", "addChildAt"]) {
    const add = proto[name];
    proto[name] = function (...a) {
      for (const c of a) if (c && typeof c === "object" && !sites.has(c))
        sites.set(c, recordSite(deepStack(), (l) => l.includes("@daichi-link")));   // skip our own frames
      return add.apply(this, a);
    };
  }
};
const nameOf = (o) => ("label" in o ? o.label : o.name) || (typeof o.text === "string" && o.text.trim().slice(0, 24)) ||
  o.texture?.label?.split("/").pop() || typeOf(o);                                  // never read `name` in 8: it warns
const hits = (o, p) => o.containsPoint?.("effects" in o ? o.worldTransform.applyInverse({ ...p }) : p) ?? false; // 7 takes the global point
const find = (o, p) => {                          // topmost first
  if (!o.visible || o.renderable === false || o.alpha <= 0) return;
  if (o.effects?.some((e) => e.containsPoint && !e.containsPoint(p, hits))) return;  // hidden by a mask
  for (let i = (o.children?.length ?? 0) - 1; i >= 0; i--) {
    const hit = o.children[i] !== o.mask && find(o.children[i], p);
    if (hit) return hit;
  }
  return hits(o, p) ? o : undefined;
};
// boxes: b = o.getBounds(true); k = canvasBox.width / renderer.screen.width; x = canvasBox.left + b.x * k …
// busy: gsap.globalTimeline.getChildren() has one that isActive() and no parent up the chain with repeat() === -1,
//       or a visible AnimatedSprite with playing && !loop
```

- In `props`, `type` is `"PixiJS " + typeOf(o)` (section 6 says why).
- Ids are `code:<n>`: the prefix makes Daichi's inspector for code-made objects open (`SceneEditor.tsx`, `PlayArea.tsx`).
- At most 500 objects, 100 from one parent. With 1000–5000 moving sprites the game kept 58–60 fps, but boxes still cost about 200 kB/s. Send all boxes while
  held; while running, only the selected object's.
- Known gap: with a `RenderLayer`, picking follows the parent order, not the layer's. Particles in a `ParticleContainer` aren't objects, so they aren't listed.

### `loader.web.ts`

`ContentStore(contentFromFiles(files))`, `tuningFor(store)`, `config(id)`, `onConfigChange(fn)`, and in dev the `FILE_EVENT` listener that calls
`store.reload`. Files come from `import.meta.glob(["/**/*.tuning.json", …the same exclusions as loader.three.ts], { eager: true, import: "default" })`. `daichi content add` copies 9 files. All [ran].

## 6. Scene view

PixiJS has no scene file and no editor. A game's screen is built by code. So the paused Scenario **is** the scene.

| Level | Here | When |
|---|---|---|
| 1 See and list | A Scenario opened in Scene view loads with `?edit=1`, freezes, and lists its objects by `label` with the line that added each [ran] | with Play |
| 2 Click and read | `pick` and `props`: type, name, line, x, y, scale, angle, alpha, visible, text [ran]. `props` must say `type: "PixiJS Sprite"`, not `"Sprite"` (see below); then today's `CodeInspector` says it can't edit it by hand yet and offers **Ask the agent** | with Play |
| 3 Change and save | The value is rewritten in the game's own code, as Phaser's code-made objects do. Proved in a scratch copy, see below | step 6 |
| 4 Drag | On top of level 3, only for objects whose `x`, `y` are plain numbers | not planned |
| 5 Open one alone | No file to open. A Scenario that shows one thing does this job | not planned |

**Should Daichi's `.scene.json`, `.actor.json`, `.screen.json` be drawn by a PixiJS loader?** Not now. The format is close (tree, x, y, scale, anchor, image, nine-slice, text, tint),
but Phaser's is about 1,200 lines (`world.ts`, `ui.ts`) plus an editor, the stage page refuses anything but Phaser, and PixiJS developers build in code, with `@pixi/layout`, or in Spine. Agents write that well. Revisit if users ask to place level art by hand.

**Why the type needs its prefix.** `CodeInspector` looks the type up in Phaser's property table (`typeDef`, `runtime/src/core/props/table.ts`), which has `Sprite`, `Text` and `Container`. With the bare name it would
show Phaser's fields for a PixiJS object and could try to write Phaser setters into the code. Our prototype sent the bare name; that was never shown in Daichi. **Test:** pick a sprite, the inspector offers only Ask the agent.

**Level 3, exactly.** What exists: the inspector, `code.site`, `code.edit`, drafts, undo, and `code-set` to the running game. What it needs:

1. `runtime/src/core/props/pixi.ts`: for each type, each property's `get`, `set` and where code writes it, for example
   `x: { ctorArg: 0, ctorKey: "x", assign: "x", setters: [{ name: "position.set", arg: 0 }] }`. Types that clash with Phaser's names (`Sprite`, `Text`, `Container`) must not share its
   table: `CodeProps` gets an optional `engine`, and the inspector picks the table by it.
2. `crates/index/src/sites.rs`: `Kind::Pixi`. A site is `new Sprite(…)`, `new PIXI.Text(…)` or `Sprite.from(…)`; its first argument is **not** taken off (Phaser's is the scene); `parent.addChild(name)` with one argument leads to the line that made `name`;
   `name.position.set(…)` and `name.anchor.x = …` count as its setters. The daemon picks the kind from the project's engine (`crates/core/src/daemon/code.rs`).
3. A value the code doesn't set yet is refused, never chained: `new Sprite().position.set(1, 2)` would put a point in the variable. The inspector must show it locked.
4. The client answers `code-set` by setting the property on objects with that `site`.

In our run `tweened.position.set(50, 400)` and `scale: 0.5` in `new Sprite({ … })` were found from the `addChild` line and rewritten to 77 and 1.5; nothing else changed. `addChild(a, b)` and objects made inside the call aren't found; they stay locked.

## 7. Everything an agent and a user can do

1. **New game in an empty folder.** The agent runs `npm create pixi.js@latest . -- --template bundler-vite` (or `starter-web`), adds `daichi content add`, sets `window.game`. Not tried in a folder that already has `.daichi/`; if the tool refuses, make it beside and move it in. Daichi must be told the engine again when `package.json` appears after `init` (section 13).
2. **Existing game.** `detect_engine` finds `pixi.js`. Play, pause, speed, console, pictures work at once, no code changed. Scenarios need the agent to write them; Configs need `daichi content add`.
3. **Set-ups.** Section 3. TypeScript and JavaScript are the same.
4. **Engine's own editor open.** There is none.
5. **Versions.** Read from the game's `node_modules`. v7 and 8.0–8.1 use the extension. Not installed: Vite says so in the server log. Two copies of PixiJS: hooks catch both (8.2+).
6. **First open.** `npm install` if missing, as for any web game. Vite's first pre-bundle takes seconds; it may reload the page once.
7. **Editing code while it runs.** Vite reloads the page: PixiJS games have no hot swap. About a second. Works while paused too [ran]. `@pixi/react` swaps components in place [think].
8. **Doesn't compile / crashes / hangs.** Vite's overlay shows in the frame and the text in the console panel [ran]. A crash at boot shows as an `error` [ran]. An endless loop freezes that frame; Stop or a reload clears it, as with any web game.
9. **Agent changes an asset the user looks at.** Files in `public/` need a page reload; Vite does it for imported ones. A tuning file changes live.
10. **Several agents, several games.** As today; each page has its own link.
11. **Agent looks itself.** Its own browser and `daichi show`.
12. **Renames or deletes a Scenario.** As today: Vite reloads the page, the list comes from the files. An open one that is gone answers `ok: false` in about 20 s.
13. **Slow loading, Scenario picked early.** It is registered when the renderer exists and waits in `until`. If the renderer itself takes over 15 s to appear, the shared core gives up (`OPEN_MS`).
14. **App made late, twice, or replaced.** Hooks fire each time; destroyed ones are dropped; the biggest canvas wins [ran].
15. **Picking again.** The newest wins; the older stops at its next frame (`Superseded`) [ran]. Same one again: runs again.
16. **Throws, hangs, missing.** Throws: reload, then `ok: false`. Hangs on a quick jump: reload after 8 s, then silence if it hangs again. Missing: `ok: false`.
17. **Needs a save, server or luck.** `run` sets the game's state through `window.game`, writes the save before the game reads it, or uses the seeded `Math.random`. Random numbers the game takes before its renderer starts aren't seeded.
18. **Pause anywhere.** The table in section 4. During loading: files go on, the picture doesn't.
19. **Own pause, time scale, fixed step.** All keep working inside the held clock. `app.ticker.stop()` by the game: pictures and the list still work, fps reads 0.
20. **Config read each frame, at boot, in a list; 60 drags a second.** Section 4, Configs.
21. **User and agent change the same file.** Handled by Daichi's own edits, not the engine: the same as in a Phaser game. Undo and Reset too.
22. **Long, failing, scene-changing action.** Answered within 30 s or reported as no answer, as today.
23. **Devices grid, turning, safe areas, density.** Section 4.
24. **Touch, keys, gamepad, pointer lock, text, audio.** Section 4. PixiJS text fields are usually HTML inputs over the canvas (`DOMContainer`); they take the keys themselves. `AudioContext` waits for a click, as in any browser; the sound library resumes it [think].
25. **View hidden and back.** The browser stops frames in a hidden frame. On return PixiJS counts at most 100 ms (`minFPS` 10) and GSAP 33 ms, so nothing jumps. Timers go on, slowly, as in a normal tab.
26. **Daichi restarts; the game restarts.** Section 4, Reconnecting. A game restart is a new `hello`.
27. **Picture, clip, strip.** Yes; section 4.
28. **Side by side.** Yes.
29. **Multiplayer, local server, login.** `run` lists each program. The official multiplayer template runs its server inside Vite, so one command. Pausing one client doesn't stop the server, and its messages still reach the game's code, so the state moves on while the picture stands.
30. **Release builds.** Web: proved clean. Phones and desktop wrap that build (Capacitor, Electron), so they are clean too.
31. **Daichi removed.** The game builds byte for byte the same [ran]. `src/content-loader/` stays and needs nothing.

Special to PixiJS:

32. **The game uses `@pixi/devtools` or sets `__PIXI_APP_INIT__` itself.** Call an earlier hook from ours. The official devtool uses `__PIXI_DEVTOOLS__`, so they don't clash ([doc](https://pixijs.io/devtools/docs/guide/installation/)).
33. **No WebGL.** PixiJS falls back to its canvas renderer: no `Mesh`, no filters, so Daichi characters don't show. `app.renderer.name` says which renderer runs (`webgl`, `webgpu`, `canvas`).
34. **`cacheAsTexture`.** Objects inside are listed, but a live change shows only after `updateCacheTexture()`.
35. **`app.destroy()` in a React effect before `init` ends** is a known mistake (PixiJS's guide says to destroy after `init` resolves). It shows in the console as the game's error.

## 8. The other tabs

| Tab | What differs |
|---|---|
| Animation and characters | The shared player works: `LiveRig.update(dt)` gives draws, PixiJS draws them as `Mesh`. Making and editing characters is unchanged. Code below. Spine (`@esotericsoftware/spine-pixi-v8`) needs the user's own Spine licence |
| Feel | No `.feel.json` player at first. Effects are code, numbers in tuning files |
| UI | No `.screen.json`. `@pixi/ui`, `@pixi/layout` or own containers. Screens still get Scenarios in `screens/` |
| Sound | `@pixi/sound` 6 with PixiJS 8 ([doc](https://github.com/pixijs/sound)) or Howler. Mix numbers in a tuning file |
| Assets | Same folders. AssetPack is run from a small plugin in `vite.config`, not as `assetpack && vite` ([doc](https://pixijs.io/assetpack/docs/guide/getting-started/vite/)). Daichi's packed sheets are Phaser multi-atlas files (`crates/engine/src/sheets.rs`); PixiJS reads a different JSON, so pack with AssetPack here |
| Code | Nothing. The code index already reads TypeScript; its Phaser asset-key scan finds nothing here |
| Build and release | `web.rs` works as is: the build command and `dist` are found from the Vite config. The templates' build runs `oxlint && tsc` first, so a type error stops a build. The multiplayer template puts the game in `dist/client` and its server in `dist/server`: the target must name `dist/client`. Not tried |
| Studio | Clips and pictures through capture and record, as in section 4 |
| Testing | Same: a real page, real taps. The testing agent sees objects by `label` |
| Retention | Same calls; the recorder is engine-free |
| Releases, Design | Nothing |

### Characters in PixiJS (`runtime/src/pixi/rig.ts`, ran)

One `Mesh` for each run of draws with the same blend, colour and mask. One character costs 0.28 ms a frame, ten 2.3 ms, fifty 11.5 ms (moves and drawing, CPU).

```ts
const BLENDS = { normal: "normal", additive: "add", multiply: "multiply", screen: "screen" } as const;
class Run {
  readonly mesh: Mesh<MeshGeometry>;
  positions: number[] = []; uvs: number[] = []; indices: number[] = [];
  constructor(texture: Texture) {
    this.mesh = new Mesh({ texture, geometry: new MeshGeometry({
      positions: new Float32Array(8), uvs: new Float32Array(8), indices: new Uint32Array(6) }) });
  }
  add(p: Float32Array, uv: Float32Array, tri: ArrayLike<number>) {
    const base = this.positions.length / 2;
    for (let i = 0; i < p.length; i += 2) this.positions.push(p[i], -p[i + 1]);   // the rig is y up, PixiJS y down
    for (const v of uv) this.uvs.push(v);
    for (let i = 0; i < tri.length; i++) this.indices.push(base + tri[i]);
  }
  flush() { const g = this.mesh.geometry; g.positions = new Float32Array(this.positions);
    g.uvs = new Float32Array(this.uvs); g.indices = new Uint32Array(this.indices); }
}
// RigView extends Container; each tick: show(live.update(Math.min(0.1, ticker.deltaMS / 1000 * timeScale)))
show(list: DrawCommand[]) {
  let used = 0, masked = 0, key = "", run: Run | undefined, into: Container = this;
  this.removeChildren();
  for (const c of list) {
    if (c.kind === "clip") {                       // masks work here (Phaser's and Three's players skip them)
      const m = this.masks[masked++] ??= newMask(); // { box: Container, shape: Graphics }, box.mask = shape
      m.shape.clear().poly(Array.from(c.polygon, (v, i) => (i % 2 ? -v : v))).fill(0xffffff);
      m.box.removeChildren(); m.box.addChild(m.shape); this.addChild(m.box);
      into = m.box; run = undefined; continue;
    }
    if (c.kind === "unclip") { into = this; run = undefined; continue; }
    const [r, g, b, a] = c.color, k = `${c.blend}|${[r, g, b, a].map((v) => v.toFixed(3))}`;
    if (!run || k !== key) {
      run?.flush(); run = this.runs[used++] ??= new Run(this.texture); key = k;
      run.positions = []; run.uvs = []; run.indices = [];
      run.mesh.tint = (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
      run.mesh.alpha = a; run.mesh.blendMode = BLENDS[c.blend]; into.addChild(run.mesh);
    }
    run.add(c.positions, c.uvs, c.triangles);
  }
  for (let i = 0; i < used; i++) this.runs[i].flush();   // again for runs a clip cut short
}
```

The texture is `Texture.from(img)` after `img.src = file.atlas.image; await img.decode()`, one per file. Not covered: the two-colour tint (`dark`); no demo character uses it.
Beats: emit them on the container, as `RigSprite` does on the scene.

## 9. What the agent is told

`sections/engines/pixi.md`, installed as the `daichi-engine` skill for these games:

```md
---
name: daichi-engine
description: Load before writing code in this game. It is a PixiJS game - how it is laid out, run and seen, and where Scenarios, numbers, sounds and screens live.
---

# PixiJS in Daichi

PixiJS draws. It has no scenes, physics, tweens or sound: this game picks its own. Before writing PixiJS code read
`node_modules/pixi.js/skills/pixijs/SKILL.md` (PixiJS's own guide, for the installed version) and the pages it names.

## Layout

- `index.html`, `src/main.ts` (makes the `Application`), `public/assets/` (images, sounds, fonts).
- `src/content-loader/`: reads the tuning files. Made by `daichi content add`. Don't edit it.
- `src/**/<id>.tuning.json`: numbers. `.daichi/scenarios/`, `.daichi/actions/`: Daichi's, never imported by the game.

## Run

- The dev script stays plain `vite` (options are fine). With `&&`, a pipe or another server, Daichi shows the game but its panels are empty.
  Run asset steps (AssetPack) from a plugin in `vite.config.ts`.
- `daichi run list` has the port. Open it in your own browser, with `?scenario=<id>` to land on a Scenario. `daichi show` takes pictures.
- `npx tsc --noEmit` finds wrong option names; Vite doesn't check types.
- Don't draw from a Web Worker: Daichi can't pause it or see into it.

## Give Daichi a way in

In `main.ts`, once everything is loaded and on the stage:

    if (import.meta.env.DEV) (window as any).game = game;

`game` is your own object: the state, and one function that starts any situation, e.g. `goto("fight", { hp: 100, wave: 3 })`. It clears the
stage (`destroy({ children: true })`), kills the tweens it started (`gsap.killTweensOf(target)`), resets state and builds the place. Every Scenario uses it.

Give objects a `label` ("player", "buyButton"): it is the name the user sees. Keep them in variables or on `game`, so a Scenario can tap them.

## Scenarios

`run(ctx, daichi, inputs)` gets `ctx = { app, stage, renderer, game }`; `ctx.game` is your `window.game`.
The app exists before the assets are loaded, so start by waiting:

    export const name = "Boss, half health";
    export const quickJump = true; // only if goto() really starts clean
    export async function run(ctx, daichi) {
      const game = await daichi.until(() => ctx.game, "the game");
      await game.goto("boss", { hp: 50 });
      await daichi.settled();
    }

- `daichi.tap(object)` taps the middle of anything on the stage. `daichi.tap(x, y)` is in canvas pixels (screen units × resolution).
- `daichi.settled()` sees GSAP tweens with an end and playing non-looping `AnimatedSprite`s. For other tweens, wait on the game's state.
- `daichi.happened("sound:coin")`: a sound by its file's name, without folder or ending.
- `daichi.step("moment", "Boss dies")` names the beat. Effects are code here, there are no feel files.

## Numbers

    import { content } from "./content-loader";
    const player = content.config("player"); // src/player.tuning.json, its `values`
    app.ticker.add((t) => (hero.x += (player.speed * t.deltaMS) / 1000));

- Read `player.speed` where you use it; the user's slider changes that same object. Copied into a `const` at boot it won't move:
  apply it again in `content.onConfigChange((id) => { … })`.
- Don't `import` a tuning file directly: it only changes on a reload.

## Time

- Move things by `ticker.deltaMS` or GSAP. Pause, step and speed in Daichi work on the page's clock, so `requestAnimationFrame`, timers, GSAP,
  physics and sound all follow without code.
- Drive physics from the ticker with a fixed step. Don't use Workers for game time.
- `app.ticker.stop()` doesn't stop `AnimatedSprite` (it runs on `Ticker.shared`) or GSAP. For the game's own pause menu, stop each.

## Screens, input, devices

- `resizeTo: window, autoDensity: true, resolution: Math.min(devicePixelRatio, 2)`. Lay out in `app.renderer.on("resize", (w, h) => …)`.
- Buttons: `eventMode = "static"`, `cursor = "pointer"`, listen to `pointertap`.
- Safe areas: read `env(safe-area-inset-*)` once from CSS; in Daichi the page's `?safe=top,right,bottom,left` has the chosen device's.

## Sound

`@pixi/sound` 6 or Howler. Keep the file names meaningful: they are the names in `happened`.

## Characters

`daichi content add` also puts Daichi's character player beside the loader: `await characters.load(["wren"])`,
`const wren = characters.add(stage, "wren", x, y)`, `wren.play("run")`. (from step 5)

## Traps

- `await app.init()` first; options in `new Application({…})` are ignored.
- `Texture.from(url)` reads only what `Assets.load` already loaded.
- Set `label`, not `name`: `name` warns in version 8.
- `server.open` in `vite.config.ts` opens a browser window at each start: leave it out.
- Top-level `await` fails `vite build` on Vite 6 and older: put the start in an async function there.
```

## 10. Changes in Daichi, file by file

| File | Change | Why Phaser can't be affected |
|---|---|---|
| `runtime/src/link/page.ts`, `web.ts`, `client.pixi.ts` | new | only loaded for `pixi` |
| `runtime/src/loader.web.ts` | new | another entry |
| `runtime/src/vite/link.ts` | `engineOf` can return `"pixi"`; `clientFile` maps it; the two extra parts of section 5, for `pixi` only | `phaser` is still checked first and is still the answer when nothing matches |
| `runtime/src/link/virtual.d.ts` | declares `virtual:daichi-libs` | types only |
| `crates/engine/src/link-vite.js` | made again: `npm run build:lint -w @daichi/runtime` | generated from the above |
| `runtime/src/core/link.ts` | `hello` gets `can?: string[]` | optional |
| `crates/project/src/config.rs` | `Engine::Pixi`, label "PixiJS" | new value |
| `crates/project/src/init.rs` | `detect_engine`: `pixi.js`, after `phaser` and `three` | checked last |
| `schemas/project.schema.json`, `runtime/schemas/` (`npm run sync:schemas -w @daichi/runtime`), `apps/web/src/generated/Engine.ts` (`npm run gen:types`) | `"pixi"` | new value |
| `crates/cli/src/main.rs` (`init`) | `Some("pixi")` and the message | new arm |
| `apps/web/src/app/Welcome.tsx` (`engineLabel`) | "PixiJS" | new case |
| `crates/engine/src/loader.rs` | `ENTRIES`: `("pixi.js", "src/loader.web.ts")`, last. The key is the npm package name (`engine_of` uses it so). Step 5 adds to `EXTRAS`: `("pixi.js", "src/characters.pixi.ts", "characters.ts")` | first match wins and Phaser is first |
| `sections/engines/pixi.md`, `crates/engine/src/skills.rs` (`all`) | the skill of section 9, only for this engine. The count in `install.rs`'s test stays: its project isn't PixiJS | Phaser projects get the same list |
| `sections/test-skill.md`, `content-skill.md`, `daichi-skill.md` | one line each: other engines, see `daichi-engine` | text |
| `runtime/src/pixi/rig.ts`, `runtime/src/characters.pixi.ts`, `runtime/package.json` (dev dependency `pixi.js`) | step 5 | new files |
| `runtime/src/core/props/pixi.ts`, `crates/index/src/sites.rs`, `crates/core/src/daemon/code.rs`, `apps/web/src/areas/play/CodeInspector.tsx`, `CodeProps.engine?` | step 6 | `Kind::Object` keeps its rules; the new kind is chosen only when the project's engine is PixiJS |

`apps/web/src/areas/play/SharedScene.tsx` needs nothing: it already loads the game itself for any engine that isn't Phaser.

## 11. Steps

1. **A PixiJS game plays, pauses and talks.** `page.ts`, a `web.ts` with `hello`, console, `perf`, pause, step, speed; `client.pixi.ts` with the hooks; `engineOf`; regenerate the plugin.
   See: the official `starter-web` template opens in Play; Pause freezes the bunny's glow and the cube; Step moves them; the console shows its logs. Unit tests: `engineOf` for `pixi.js`, both, neither; `page.ts` timers in vitest.
2. **Scenarios, Actions, Events, pictures.** The rest of `connectWeb`, with `tap`, `settled` and `happened`. See: a Scenario that taps "Jump" and waits for `sound:sfx-press` ends well, from a fresh page and as a quick jump.
3. **Configs and the project itself.** `loader.web.ts`, `Engine::Pixi`, the CLI, the label, the skill. See: `daichi content add` in the template, a speed slider moves the game live; Reset puts it back; the Welcome list says PixiJS.
4. **The list, pick and Scene view levels 1–2.** Tree, boxes, pick, props, sites, `edit=1`. See: open a Scenario in Scene view, click a masked object, the inspector shows its name and line.
5. **Characters.** `pixi/rig.ts`, `characters.pixi.ts` (the same `load`, `add`, `play`, `queue`, `wear` as `GameCharacters`). See: `cowgirl-hero` from the demo runs beside its picture in the Animation tab.
6. **Change a number by hand.** Section 6, level 3. See: change a sprite's x in the inspector; the game moves at once, the code has the new number, Undo puts it back.
7. **Later, if asked:** `.feel.json` in PixiJS; boxes in layer order.

After each step: `npm run lint && npm run typecheck && npm test`, open the demo Phaser game in Play once, and build the PixiJS game and search `dist/` for `daichi`.

## 12. Risks and open questions

- **The biggest: replacing the page's clock.** A library we didn't try may keep its own copy of a clock call before us, or notice. We tried PixiJS, GSAP, Matter, `@pixi/sound`, Howler, `@pixi/ui`, React and Vite's own client. Not tried: Rapier, Colyseus, Spine, tween.js, video.
- `event.timeStamp` stays real time. A game that compares it with `performance.now()` after a pause gets a wrong difference. Not tried.
- Pausing isn't perfect for timers a game sets from a finished download while held (section 4).
- WebGPU was run only on a software adapter. A CDN import map wasn't tried; a full-URL module import worked.
- Real phones (the `device-…` sessions) weren't tried with a PixiJS game.
- `extensions.add` with an application plugin is public API, but `__PIXI_APP_INIT__` isn't documented; it's in the source since 8.2.0. If it goes, the extension works in every version we tried; that needs importing the game's `pixi.js`.
- The starter template ran at 46–50 fps here, on a busy PC. Measure on a quiet one.
- `CLAUDE.md` says "Phaser, Three.js" only. PixiJS is a web engine, so the owner may just add it to that line.

## 13. What I need from the shared part

**One shared client for the web engines, split like this.** `page.ts` (clock, sound, input) and `web.ts` (Play's wiring) have no engine in them; each engine adds one `client.<engine>.ts` that fills `WebEngine` (section 5). `loader.web.ts` gives numbers to any of them. Babylon.js and PlayCanvas should use the same three. Phaser's client and `client.three.ts` stay as they are. Whoever builds first writes the shared files; the others only add theirs.

`can` for PixiJS: `pause`, `step`, `speed`, `scenario`, `action`, `config`, `capture`, `record`, `replay`, `mute`, `tree`, `rects`, `pick`, `props`. Later `set`.

Additions I'd ask for, all small:

1. **Hello again after a reconnect.** `Link` (`runtime/src/core/link.ts`) keeps quiet when its socket reopens. Add an optional `onReopen` callback; `web.ts` uses it to send `hello`, `scenarios`, `status`, `tree`. Phaser and Three don't pass it, so they don't change.
2. **`BROWSER=none`** in `start_proc` (`crates/core/src/daemon/procs.rs`) for programs Daichi starts. The official PixiJS templates open a browser window otherwise.
3. **Clip time.** An optional `now` for `runtime/src/core/recorder.ts`, so a clip taken in slow motion can keep real time.
4. **Say when a Scenario hangs.** On a fresh page a `run` that never ends never answers. Showing "still getting there" after a while would do; no gate.
5. **Send the speed again** when a game says `hello`: after a reload the game runs at 1× while the menu says otherwise.
6. **Look at `package.json` again** when the engine is `other`: a game made after Daichi was opened keeps the wrong engine, and the plugin and the project can then disagree.

Corrections to the README:

- "`hello` clears everything known about that session" isn't quite so: `crates/core/src/daemon/link.rs` keeps logs, `perf`, tool, space and capture.
- "Pause, step, speed" doesn't say that **Speed does nothing to a plain Three.js game's own loop**: `timescale` only sets Daichi's own `loop` (`runtime/src/three/devlink.ts`).
- "A game with neither gets the Phaser client" is confirmed by running: no socket opens at all.
- `restart-scene`: confirmed, nothing in `apps`, `crates` or `runtime` sends it.
