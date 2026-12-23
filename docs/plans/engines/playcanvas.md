# PlayCanvas

23 December 2026 · plan only, nothing here is built. Read [README.md](README.md) first; this page builds on it.
**[ran]** = run here, **[doc]** = read in official docs or the engine's own source, **[think]** = not proven, with a test in the steps.

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.

## 1. In short

- Games made with PlayCanvas **as code** (the npm engine, its HTML tags, its React version) can work in Play almost as well as
  Phaser: pause, step, speed, Scenarios, Events, Actions, live numbers, pictures, clips, side by side, and a list of everything in the scene.
- We tried it: a test game with physics, animation, particles, a button and sound ran against a stand-in for Daichi. So did PlayCanvas's own platformer starter.
- The game's files need no change. PlayCanvas has an official "door" for tools like Daichi since October 2026; older versions have a second way in.
- Scene view: see everything, click a thing, read and change its settings while the game runs. **Keeping** such a change in the game's files is not solved for scenes written in code; the agent writes it.
- Games made in PlayCanvas's **online Editor** live on PlayCanvas's servers. They work only after they are downloaded as a project, and changes made there later don't come back.
- Not hard: about 550 lines, half of them shared with Babylon.js and PixiJS. Nothing of Phaser's is touched.

## 2. What we checked

"Source" is the npm package `playcanvas@2.25.0`, folder `build/playcanvas.dbg/src/`. Browser: Chrome 156 headless on an RTX 5090, WebGL2, Vite 8.3.6.

| Fact | Sure | Where |
|---|---|---|
| Stable is 2.25.0 (17 Dec 2026). LTS is 1.77.0. `@playcanvas/web-components` 0.33.0, `@playcanvas/react` 0.12.0, `create-playcanvas` 0.17.0 | [ran] | `npm view`, 23 Dec 2026 |
| At the end of `AppBase.init()` the engine calls `globalThis[Symbol.for("playcanvas.inspector")]?.register(app, {version, revision, protocol: 1})`, in production builds too, unless `AppOptions.devtools` is `false` | [ran] | `framework/app-base.js`, `app-options.js` |
| That hook is in 2.23.0, 2.24.0 and 2.25.0, not in 2.22.0 or older | [ran] | looked inside each npm package |
| `AppBase.getApplication()` gives the current app in every version tried; `app` fires `destroy` | [ran] 2.22.0, 2.25.0 | same |
| Today Daichi gives a PlayCanvas game the Phaser client. It fails with `Could not resolve "phaser"`, **the game itself runs on**, and no socket opens | [ran] | Daichi's own plugin on the test game |
| The engine keeps `performance.now` bound when its module loads, so a clock must be replaced before that | [doc] | `core/time.js` |
| `tick`: `dt = clamp(ms / 1000, 0, maxDeltaTime) * timeScale`, `maxDeltaTime` 0.1; then `frameupdate`, `update(dt)`, `framerender`, `render()` (if `autoRender` or `renderNextFrame`), `frameend` | [doc] | `framework/app-base.js` |
| Holding the page clock stops the update loop, scripts, `anim`, particles, physics, `setTimeout`, `setInterval`, CSS animation and Web Audio; nothing moved in 1.5 s | [ran] | section 5's clock |
| 60 steps are exactly 60 engine frames, and a ball falls 4.91 to 5.12 m (seven runs; 60 exact physics steps would give 4.99). So physics is close, not identical, from run to run; the likely cause is time left over inside Ammo's own fixed step [think] | [ran] | Ammo |
| Speed 0.25, 2, 4 measured as 0.249, 2.01, 3.98 for the engine, the same for timers | [ran] | 60 fps |
| Games use `app.timeScale = 0` for their own pause (official first-person starter), so Daichi must not touch it. After our pause and play it is still the game's 0 | [ran] | |
| The page coming back into view, or a click, makes `SoundManager` resume its `AudioContext`. With our `resume` it stays silent while held | [ran] | `platform/sound/manager.js` |
| Physics is `rigidbody` system's `step(dt, 10, 1/60)`, driven by `dt` | [doc] | `framework/components/rigid-body/system.js` |
| `app.render()` then `toDataURL()` in the same task gives the picture: running, held, and with `autoRender = false` | [ran] WebGL2 | |
| WebGPU: the hook, the link and pause work. The picture is **not proven**: only a software adapter was here and it broke | [ran] in part | |
| React makes "null" apps to check props, and strict mode makes a first app that never draws a frame | [ran] | `app.graphicsDevice.isNull` |
| A plain `import x from "./a.tuning.json"` in the game is the same object as in our `import.meta.glob`; changing it in place changes the game, named imports too | [ran] | Vite 8.3.6 |
| `import("playcanvas")` from Daichi's folder gives the game's own copy of the engine under Vite (`app instanceof AppBase`) | [ran] | |
| `TranslateGizmo` made that way drags an entity, also while the game is held | [ran] | |
| `vite build` of a game played this way has no trace of Daichi | [ran] | grep of the output |
| Starters run `vite --open`; `BROWSER=none` stops the browser from opening | [ran] | |
| Editor downloads come as a static website or as an "NPM + Vite Project", which "is a work in progress" | [doc] | [Downloading a Build](https://developer.playcanvas.com/user-manual/editor/publishing/downloading.md) |

## 3. How games in this engine are made

| Kind | How to recognise it | On disk | Support |
|---|---|---|---|
| **npm engine + Vite** (`npm create playcanvas@latest`) | `package.json` has `playcanvas` | everything | **first** [ran: own game and the platformer starter] |
| **Web Components** (`<pc-app>`) | `@playcanvas/web-components` | the scene is in `index.html` | first, same client [ran] |
| **React** | `@playcanvas/react` | the scene is in `.tsx` | first, same client [ran] |
| **Script tag** (`playcanvas.js`, global `pc`) in a page served by Vite | `engine: "playcanvas"` in `project.json` | everything | first, same client [ran with a local copy, 2.22.0 and 2.25.0]; a CDN address should be the same [think] |
| **Editor project, downloaded as npm** | `src/data/config.json` and `src/data/scenes/*.json`, Vite | everything, as a copy | should be the same client; **not tried**, needs an account |
| **Editor project, static download** | `__settings__.js` or `js/index.mjs`, plus `config.json` | built files, sources minified | Play only, when served by Vite; not tried |
| **Editor project as it is** | no game folder; or a `pcconfig.json` (`pcsync`) with scripts only | scripts at most; scenes and assets are on PlayCanvas's servers | not in Play |
| Webpack, Parcel, Next.js, a command with `&&` | the run command isn't plain Vite | | runs unlinked, as today |

What an agent can do with an **online Editor project** [doc]: `pcsync` (needs an API key) pushes and pulls script text; the VS Code extension the
same; the Editor's MCP server (130 tools) edits scenes but needs the Editor open and connected in a browser; the REST API can start a download with `format: "npm"`.
Daichi drives none of these. The honest path: the user downloads it as **NPM + Vite Project**, and that folder becomes the game from then on. A new download replaces it.

Daichi's `detect_engine` (`crates/project/src/init.rs`) reads `package.json` in the game's root only. A game in a subfolder is opened at that subfolder.

## 4. Play, piece by piece

"The client" is section 5. "Test" says what to do in a real game.

### Start, ready, stop
- **Today:** the Phaser client is added and dies; the game shows, "Starting the game…" stays.
- **Here:** `engineOf` answers `playcanvas`; the page gets the clock (a plain inline script) and then `client.playcanvas.ts`. The client connects **at page load** and says
  `hello` with an empty version, so pause, console and numbers work while the game loads. When the app has its first frame (`frameupdate`) it says `hello` again with the engine's version and sends scenarios, status and tree.
- **Goes wrong:** a crash at boot: the error arrives as an `error` message [ran]. An app made and thrown away before its first frame is ignored [ran]. `devtools: false`, engines before 2.23 and classic pages are found by
  asking `AppBase.getApplication()` every 200 ms until there is one [ran 2.22.0].
- **Browser window:** starters use `vite --open`, and `dev_command` keeps that flag, so each start would open the user's browser with a second game. Set `BROWSER=none` for linked runs.
- **Stop** is unchanged.
- **Test:** make a starter, press Play: the note goes away, no browser window opens, the version is 2.x.

### The picture
The page in the frame, as today. Nothing to do. VR and AR can't start in the frame: its `allow` has no `xr-spatial-tracking` (`GameFrame.tsx`). A real browser is the way [think].

### Input
The browser's own. Pointer lock works in a frame like Daichi's [ran]. **While held, mouse and key events still reach the game's listeners** [ran]; what they set shows on resume. Same in Three.js; leave it.

### Devices, turning, safe areas
- A new size loads a new page (the frame's key has the size in it), so the game starts at that size. Games using `FILLMODE_FILL_WINDOW` and `RESOLUTION_AUTO` fit by themselves.
- Four copies at different sizes ran at once [ran].
- Safe areas: PlayCanvas has no notion of them, and `env(safe-area-inset-*)` is 0 in a frame. `safe` is left out of `can`. Later the client can set CSS variables for HTML HUDs.

### Mute
The desktop app mutes the webview. Nothing to do. Scene view (`edit=1`) must be silent: `page.mute()` keeps every `AudioContext` suspended, also after a click [ran].

### Pause, step, speed
We hold the **page's clock**, never `app.timeScale`.

| | Pause | Step (1/60 s) | Speed |
|---|---|---|---|
| Update loop, scripts' `update`, `app.on("update")` | stops [ran] | one frame, `dt` 0.01667 [ran] | follows [ran] |
| `anim`, `animation`, `sprite`, particles, `tween.js` | stop, they run on `dt` [ran: anim, particles] | one frame | follow |
| Physics | stops [ran] | about one 1/60 step (see section 2) [ran] | follows; Ammo makes several steps a frame [ran at 4×] |
| `setTimeout`, `setInterval` | stop [ran] | due ones fire first [ran] | follow [ran] |
| Promises, `await fetch` | run on; anything waiting for a frame or timer waits | | not affected |
| Web Audio | suspended [ran] | silent | normal pitch |
| `<video>`, `<audio>` | paused [think] | still | `playbackRate` [think] |
| CSS animation of an HTML HUD | paused [ran] | moves 16.7 ms [ran] | follows [think] |
| Workers, a server | run on | | not affected |

- **Limit:** at high speed on a slow game, `dt` stops at `maxDeltaTime` (0.1 s): 4× needs 40 fps or more. Leave it, the game's own setting.
- Daichi's own files and Vite's page client need the **real** timers. Otherwise a held page can't reconnect, and code saved while held never reloads the page. Both happened here, both are fixed by one `transform` in the plugin [ran].
- **Test:** pause with music, particles and a falling body; step 60 times; 0.25× and 4×; pause, save a code file, see the page reload.

### Start over
A fresh page, as today: 1.9 to 2.8 s to a finished Scenario in the test game, physics WASM included [ran].

### Scenarios on a fresh start
- `run(app, daichi, inputs)`: the first argument is the **`AppBase`**. In code `app.root.findByName("door")` is the way in.
- **README's 15 s limit goes away.** `DaichiRuntime` would give up 15 s after page load (`OPEN_MS`, `runtime/src/core/runtime.ts:182`). The client keeps `scenario` out of the runtime's mode and runs it itself after the first frame. A game that needed 17 s to load still opened its Scenario [ran].
- A Scenario that throws answers `scenario-done {ok: false}` and the error is in the console [ran]. An unknown id the same [doc: same code path].

### Quick jump
`forwardProbes` as it is. Sent while the game was still loading for 7 s, it opened a fresh page after 5 s and finished there [ran].

### Chapters and Events
`registerScenarios` as it is: `drop.high` jumped, `drop:bounce` answered with its message [ran].

### The toolkit
| | Here |
|---|---|
| `until`, `frames`, `step` | as they are; frames follow the held clock |
| `settled` | waits for: an `anim` layer moving between states or in a state that doesn't loop and isn't at its end; a `sprite` clip or `particlesystem` that doesn't loop; tweens of the engine's `scripts/animation/tween.js`. A 1.5 s one-shot took 1.56 s, a 2 s burst spread over 1 s took 3.07 s [ran]. Bodies in motion, GSAP and hand-made movement are not seen; use `until`. The game's own `timeScale = 0` counts as still |
| `happened` | `sound:<slot name>`, `scene:<file name>`, `effect:<moment>` [ran] |
| `tap(entity)` | an `element` on a screen: middle of `canvasCorners`; a 3D entity: middle of its box through the camera; also a component, or a name as text [ran] |
| `tap` on a touch page | the button works through mouse events [ran]. A game that only listens to `app.touch` doesn't get it: on a page with touch, send `TouchEvent` instead of mouse events (made ones reach `app.touch` and `element` [ran]). `makeKit` takes a `send` for this |
| `press` | works; the engine reads `keyCode`, which `dispatch` sets [ran] |

### Actions
As they are; `run(app, inputs, daichi)` [ran]. One that loads a new scene: `app.scenes.changeScene(...)` keeps the same app, so nothing is lost.

### Configs
- The game reads `import player from "./player.tuning.json"` and uses `player.values.speed` **when it needs it**. No loader is needed: in dev the client changes that same object in place [ran], 60 times a second at 60 fps [ran], lists too [ran].
- `import { values } from "./player.tuning.json"` works live as well [ran] and lets the build drop the words and ranges [think].
- Draft, Save, Reset and undo are the daemon's; the file written comes back as `daichi:reload` with no page reload [ran].
- **Values copied at boot** (`addComponent("light", { intensity: v.light })`, a script's field set once) don't follow. The skill says to read at use, or to re-apply on `app.on("update")`. The knob's `apply: "scene"` has no sender today (README).
- Outside Daichi (a phone build, a release) the JSON is just data in the bundle.

### Watches
`probes.watch` only exists for games on `@daichi/runtime`. Nothing new here; the inspector shows live script values instead.

### Moments
PlayCanvas has events, so the plain way is the bridge: the game's own code calls `app.fire("moment", "win", position)` and its effects script listens with `app.on("moment", …)`.
The client listens too, and notes it for takes and traces [ran]. Daichi's `moment {id}` fires the same event, so a preview plays exactly what the game plays.

### Console, errors, numbers
`captureConsole` from page load. `perf` once a second: frames from `frameend`, draws from `app.stats.drawCalls.total`. Not sent while held.

### Pictures and clips
- `capture`: `app.render()` + `toDataURL()` [ran]. HTML drawn over the canvas is not in it, as in Three.js.
- `record`: `forwardCapture` with `onFrame` on `frameend`, `hold` from the clock. This machine's headless Chrome has no H.264 encoder that fits, so only the `record-piece` way ran [ran]; the `rec-config` way is the same shared code.

### Frame by frame, and the play check
`show/clock.js` goes in first and ours sits on top of it. With Daichi's real `clock.js`, `ready`, `start`, 30 steps, `frame` and `result` worked, `dt` 0.0167 every time [ran].
`frame()` gives cameras (name, x, y) and `timeScale`.

### Old and new side by side
Mouse and keys recorded and played again gave the same clicks and jumps [ran, one page]. `Math.random` is seeded; `pc.math.random` uses it [doc: `core/math/math.js`]. Physics does **not** repeat exactly, even with the same 60 steps (section 2), so bodies can drift apart between old and new. Fine for looking, not for proof.

### Reconnecting
`Link` keeps silent when its socket opens again, so a restarted Daichi knows nothing about the game. With an optional `onReopen` the client says everything again; paused, it came back in 0.5 s, still listed as paused, and Play worked [ran].

### How the agent runs and sees the game
As for other web games: `daichi run list`, `daichi show`, `daichi action run`. In its own browser the page works without Daichi's address [ran]. PlayCanvas's own Inspector (backquote key, in starters) works beside the client [ran]; its F9 sets `app.timeScale = 0`, so its pause and Daichi's are separate.

## 5. The add-on

Nothing goes into the game. The files ship in `.daichi/local/link/runtime/src/link/` with the rest (`crates/engine/build.rs` takes every file in `runtime/src`), and only `vite serve` with Daichi's config sees them.

| File | What | Shared |
|---|---|---|
| `runtime/src/link/clock.js` | the page clock, plain JavaScript, inline | any web engine |
| `runtime/src/link/page.ts` | types for `globalThis.__daichiPage` | any web engine |
| `runtime/src/link/web.ts` | the wiring to Daichi | any web engine |
| `runtime/src/link/client.playcanvas.ts` | finding the app and speaking PlayCanvas | no |

**Release proof:** the plugin has `apply: "serve"`; `LINK_MARKER` in `core/link.ts` is what the gate looks for (`crates/engine/src/checks/gate.rs:19`).

### The plugin (`runtime/src/vite/link.ts`)

```ts
// engineOf: phaser first, then three, as today; then
if (uses("playcanvas") || uses("@playcanvas/react") || uses("@playcanvas/web-components")) return "playcanvas";
// …and when package.json names no engine: .daichi/project.json's `engine`, only when it is "playcanvas"
// (script-tag pages). [think]: the test pages were found through package.json. Step 2 tests it.

const web = engineOf(root) === "playcanvas"; // later: any engine on web.ts
const ENGINE_ID = "virtual:daichi-engine";   // the game's own engine, or nothing when it isn't from npm

// Daichi's files and Vite's client keep the page's real timers while the game is held.
transform(code, id) {
  if (!web || !client || !(id.startsWith(dirname(dirname(client))) || id.endsWith("/vite/dist/client/client.mjs"))) return undefined;
  return { code: `const { setTimeout, setInterval, clearTimeout, clearInterval } = globalThis.__daichiPage.real;${code}`, map: null };
},
// resolveId: if (id === ENGINE_ID) return `\0${ENGINE_ID}`;
// load:      if (id === `\0${ENGINE_ID}`)
//              return (await this.resolve("playcanvas", join(viteRoot, "index.html"))) ? 'export * from "playcanvas";' : "export {};";
// transformIndexHtml, before the module script: { tag: "script", children: <text of clock.js>, injectTo: "head-prepend" }
```

The clock must be a **classic inline** script: module scripts run after a classic page has already made its app [ran]. Two traps met here [ran]:

- Its text must hold no `<head>`, `<html>`, `<body>`, `</script>` or `$`, comments included. In a page without a `<head>`, Vite found the one in our comment and put its own tag in the middle of the script.
- `clock.js` and `page.ts` must not share a base name; `./page` would find `page.js` first.

### `clock.js` (the version that ran)

```js
(() => {
  const g = globalThis;
  const own = (o, k) => o[k].bind(o);
  const real = {
    raf: own(g, "requestAnimationFrame"), now: own(performance, "now"),
    setTimeout: own(g, "setTimeout"), setInterval: own(g, "setInterval"),
    clearTimeout: own(g, "clearTimeout"), clearInterval: own(g, "clearInterval"),
  };
  const cancel = own(g, "cancelAnimationFrame");
  const gap = Date.now() - real.now();
  let rate = 1, held = false, realFrom = 0, gameFrom = 0, id = 0x40000000, asked = false, quiet = false;
  const at = (t) => gameFrom + (held ? 0 : (t - realFrom) * rate);
  const now = () => at(real.now());
  const rebase = () => { const t = real.now(); gameFrom = at(t); realFrom = t; };
  const run = (fn, ...a) => { try { fn(...a); } catch (e) { reportError(e); } };
  performance.now = now;
  Date.now = () => Math.round(gap + now());

  const frames = new Map();
  const draw = (t) => { for (const [n, cb] of [...frames]) if (frames.delete(n)) run(cb, t); };
  const ask = () => {
    if (held || asked || !frames.size) return;
    asked = true;
    real.raf((t) => { asked = false; if (held) return; draw(Math.max(0, at(t))); ask(); });
  };
  g.requestAnimationFrame = (cb) => { frames.set(++id, cb); ask(); return id; };
  g.cancelAnimationFrame = (n) => { if (!frames.delete(n)) cancel(n); };

  const timers = new Map();
  const stop = (t) => { real.clearTimeout(t.real); t.real = undefined; };
  const arm = (n, t) => { stop(t); if (!held) t.real = real.setTimeout(() => { if (!held) fire(n, t); }, Math.max(0, (t.due - now()) / rate)); };
  const fire = (n, t) => {
    if (!timers.has(n)) return;
    if (t.every === undefined) timers.delete(n);
    else t.due = Math.max(t.due + Math.max(t.every, 4), now());
    run(t.fn, ...t.args);
    if (timers.has(n)) arm(n, t);
  };
  const timer = (every) => (fn, ms, ...args) => {
    if (typeof fn !== "function") return (every ? real.setInterval : real.setTimeout)(fn, ms);
    const wait = Math.max(0, Number(ms) || 0);
    const t = { fn, args, due: now() + wait, every: every ? wait : undefined };
    timers.set(++id, t);
    const n = id;
    arm(n, t);
    return n;
  };
  const clear = (n) => { const t = timers.get(n); if (!t) return real.clearTimeout(n); stop(t); timers.delete(n); };
  g.setTimeout = timer(false); g.setInterval = timer(true); g.clearTimeout = g.clearInterval = clear;

  const contexts = new Set(), wanted = [], media = new Set();
  if (g.AudioContext) g.AudioContext = class extends g.AudioContext {
    constructor(o) { super(o); contexts.add(this); if (held || quiet) void super.suspend(); }
    // An engine turns its sound on by itself (a click, the tab showing again): not while held.
    resume() { return held || quiet ? new Promise((r) => wanted.push(() => super.resume().then(r))) : super.resume(); }
    close() { contexts.delete(this); return super.close(); }
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { media.add(this); this.playbackRate = rate; return play.call(this); };
  let still;

  g.__daichiPage = {
    real, now, isHeld: () => held, rate: () => rate,
    hold(on) {
      if (on === held) return;
      if (on) {
        rebase(); held = true;
        for (const t of timers.values()) stop(t);
        still = {
          sound: [...contexts].filter((c) => c.state === "running"), media: [...media].filter((m) => !m.paused),
          css: document.getAnimations().filter((a) => a.playState === "running"),
        };
        for (const c of still.sound) void c.suspend();
        for (const m of [...still.media, ...still.css]) m.pause();
        return;
      }
      realFrom = real.now(); held = false;
      if (!quiet) { for (const c of still.sound) void c.resume(); for (const go of wanted.splice(0)) go(); }
      for (const m of still.media) play.call(m).catch(() => {});
      for (const a of still.css) a.play();
      for (const [n, t] of timers) arm(n, t);
      ask();
    },
    step(ms = 1000 / 60) { // while held: the timers due, then one frame
      if (!held) return;
      gameFrom += ms;
      for (const [n, t] of [...timers].sort((a, b) => a[1].due - b[1].due)) if (t.due <= gameFrom) fire(n, t);
      for (const a of still.css) a.currentTime = Number(a.currentTime ?? 0) + ms;
      draw(gameFrom);
    },
    speed(s) {
      rebase(); rate = Math.max(0.01, s);
      for (const m of media) m.playbackRate = rate;
      for (const a of document.getAnimations()) a.playbackRate = rate;
      for (const [n, t] of timers) arm(n, t);
    },
    mute() { quiet = true; for (const c of contexts) void c.suspend(); },
  };
})();
```

### `web.ts`: what each engine gives, and the parts that are easy to get wrong

```ts
export interface WebGame {
  game: unknown;                               // what a Scenario's run gets
  canvas(): HTMLCanvasElement | undefined;
  render(): void;                              // draw now, move nothing
  onFrame(cb: () => void): () => void;
  busy(): boolean;
  point(target: unknown): { x: number; y: number } | undefined; // CSS px in the canvas
  numbers(): FrameNumbers;                     // link/check.ts
  draws(): number | undefined;
  scene(): string | undefined;
  tree(): TreeNode[];
  rects(only?: string): Record<string, Rect>;
  pick(x: number, y: number): Promise<string | null>;
  props(id: string): { type: string; name: string; fields: Field[] } | undefined;
  set(id: string, key: string, value: Json): boolean;
  moment(id: string, at?: unknown): void;
}
// startWeb(engine, can) returns { show(game, version), gone(game), noteMoment(id) }

// 1. The Scenario in the address is run here, after the first frame, however long that takes.
const { scenario, inputs, ...rest } = readMode(location.search);
const runtime = new DaichiRuntime(content, { dev: true, mode: rest });
const opened = scenario
  ? first.then(() => run?.(scenario, inputs) ?? Promise.reject(new Error(`no Scenario "${scenario}"`)))
      .then(() => true, (e) => { console.error("[daichi]", e); return false; })
  : Promise.resolve(true);

// 2. Numbers: the very objects the game imported.
const tuning = import.meta.glob<JsonObject>(
  ["/**/*.tuning.json", "!**/node_modules/**", "!**/dist/**", "!**/.daichi/**"], { eager: true, import: "default" });
runtime.onChange((files) => {
  for (const f of files) {
    const live = tuning[f.startsWith("/") ? f : `/${f}`], now = runtime.fileJson(f);
    if (live && now) patchInPlace(live, structuredClone(now) as JsonObject); // core/config.ts
  }
});

// 3. Said at page load, when the game is up, and when Daichi comes back.
// (`link` is undefined in the agent's own browser. `first`: a promise `show` resolves with the game.
// `run`: what `registerScenarios` returned. `real`: page.real. `shot`: capture → `scenario-shot`.)
const greet = () => {
  if (!link) return;
  link.send({ type: "hello", engine, version, mode: mode.mode, can });
  link.send({ type: "scenarios", scenarios: runtime.probes.scenarioList() });
  lastTree = ""; lastRects = new Map();
  status();
};
if (link) {
  link.onReopen = greet;
  greet();
  forwardProbes(link, runtime.probes, undefined, (id) => void first.then(() => real.setTimeout(() => shot(id), 600)), opened);
}

// core/link.ts, class Link: `onReopen?: () => void;  private opened = false;` and at the end of ws.onopen:
if (this.opened) this.onReopen?.();
this.opened = true;
```

- `kit.point` wants backing pixels: multiply by `canvas.width / canvas.clientWidth`.
- Every 250 ms on the **real** clock: the tree if its JSON changed, and rects that moved. Send rects with `link.send`, not `link.sendRects`, which waits for a game frame and never leaves while held.
- **Rects only for the selected thing when there are over 300 entities**, all in Scene view. A first version that looked up the camera for every corner made a 2,000-entity game take 602 ms a frame; now 17 to 19 ms, the same as without Daichi [ran].
- `props` as it ran: `{type: "props", id, info: {type, name, n: 1, count: 1, values: {}}, fields}`. Type and name go under `info`; spread beside the message they overwrite its `type` [ran].
- Field keys, also used by `set`: `enabled`, `position`, `rotation`, `scale`; `<component>.<property>` (`render.castShadows`); `script.<scriptName>.<field>` (`script.spinner.speed`) [ran].
- When the last app is destroyed send an empty tree, or Daichi keeps showing the old one [ran].
- In `edit=1`: `page.mute()` at start; 600 ms after the Scenario: picture, `hold(true)`, `status {paused: true, scenario}` [ran].

### `client.playcanvas.ts`: finding the app

```ts
const KEY = Symbol.for("playcanvas.inspector");
const games = new Map<AppBase, WebGame>();
let version = "";
const add = (app: AppBase, v: string) => {
  if (games.has(app) || !app.graphicsDevice || (app.graphicsDevice as { isNull?: boolean }).isNull) return;
  const g = playcanvasGame(app);
  games.set(app, g);
  app.once("destroy", () => drop(app));
  // An app made and thrown away again (React's strict mode) never gets a first frame.
  app.once("frameupdate", () => { version = v; listen(app); web.show(g, v); });
};
const drop = (app: AppBase) => {
  const g = games.get(app);
  games.delete(app);
  if (!g) return;
  web.gone(g);
  const last = [...games.values()].at(-1);
  if (last) web.show(last, version);
  else page.real.setTimeout(ask, 200);
};
const before = scope[KEY]; // the starters' own Inspector, or a browser extension
scope[KEY] = {
  register(app, info) { before?.register?.(app, info); add(app, info.version); },
  unregister(app) { before?.unregister?.(app); },
};
// Classic pages (the app exists already), engines before 2.23, and `devtools: false`: ask the engine.
let engine: { AppBase?: { getApplication?(): AppBase | undefined }; version?: string } | undefined;
const ask = () => {
  if (games.size > 0) return;
  const pc = (globalThis as { pc?: typeof engine }).pc ?? engine;
  const app = pc?.AppBase?.getApplication?.();
  if (app) add(app, pc?.version ?? "?");
  page.real.setTimeout(ask, 200);
};
page.real.setTimeout(ask, 0);
void import("virtual:daichi-engine").then((m) => { engine = m; }, () => {});
```

Several apps: the newest that drew a frame is the game; when it goes, the one before is back [ran 2.25.0]. On an engine without the hook only the first is seen [ran 2.22.0].
Only `import type` from `playcanvas` at the top of the file: a real import would load the engine for pages that bring their own.

### `client.playcanvas.ts`: what happened, where things are, what is still moving

```ts
function listen(app: AppBase) {
  const hear = (c) => {
    for (const s of Object.values(c.slots)) if (s.isPlaying) happened.note(`sound:${s.name}`); // autoPlay
    c.on("play", (s) => happened.note(`sound:${s.name}`));
  };
  for (const c of app.root.findComponents("sound")) hear(c);
  app.systems.sound?.on("add", (_e, c) => hear(c));
  // loadScene, loadSceneHierarchy, changeScene on app.scenes: wrap each, note `scene:<file name>` in its callback.
  app.on("moment", (id) => { happened.note(`effect:${id}`); web.noteMoment(id); }); // trace.moment + played.note
}

// The camera that draws the world. findComponents walks the whole scene: once a frame at most.
const camera = () => {
  if (camAt !== app.frame || !cam?.entity) {
    camAt = app.frame;
    cam = app.root.findComponents("camera").filter((c) => c.enabled && c.entity.enabled && !c.renderTarget)
      .sort((a, b) => a.priority - b.priority)[0];
  }
  return cam;
};
// World point → CSS px in the canvas; nothing when it is behind the camera.
const project = (p) => {
  const from = camera().entity.getPosition(), f = camera().entity.forward;
  if ((p.x - from.x) * f.x + (p.y - from.y) * f.y + (p.z - from.z) * f.z <= camera().nearClip) return undefined;
  return camera().worldToScreen(tmp.set(p.x, p.y, p.z)); // tmp: one Vec3 kept for this
};
// A rect: an element on a screen → element.canvasCorners (already CSS px); an element in the world →
// element.worldCorners projected; anything drawn → the 8 corners of each meshInstance.aabb projected
// (render.meshInstances, model.meshInstances).

busy() {
  if (app.timeScale === 0) return false; // the game's own pause: nothing will get anywhere
  for (const c of app.root.findComponents("anim")) {
    if (!c.enabled || !c.entity.enabled || !c.playing) continue;
    for (const l of c.layers) {
      if (!l.playing) continue;
      if (l.transitioning) return true;
      const s = l._controller.activeState; // private: guard with ?.
      if (s && !["START", "END", "ANY"].includes(l.activeState) && !s.loop && l.activeStateProgress < 1) return true;
    }
  }
  // sprite: currentClip.isPlaying && !currentClip.loop · particlesystem: isPlaying() && !loop
  return (app._tweenManager?._tweens ?? []).some((t) => t.playing && !t.loop);
}
```

- `app.systems.<name>`, `slots`, `layers` may be missing in a game with few systems: use `?.`.
- `render: () => app.render()`, `onFrame` on `frameend`, tree from `app.root.find((n) => n !== app.root && "guid" in n)`: id = `guid`, type = the component names.
- Find by id with that same walk, **not** `app.getEntityFromIndex`: with React's two apps it answers for the wrong one [ran].

## 6. Scene view

| Level | Here | Sure |
|---|---|---|
| 1 See | Tree of entities with stable GUIDs in Editor scenes (new ones each load for code-made entities), rects, picture. The Scenario's page with `edit=1`, held | [ran] |
| 2 Click, read | Topmost screen `element` first by `drawOrder`, then the nearest mesh box along the ray from `screenToWorld`. Boxes, not triangles: good enough to choose by. `Picker` is exact but needs the engine and a render; not needed. Settings: enabled, position, rotation, scale; every component property with a getter and a setter that is a number, text, yes/no, `Color` or `Vec`; every plain field of a script | [ran] |
| 3 Change | Assign the property; clone a `Color` or `Vec`, set it, assign it, so the setter runs. After moving an entity with a body call `rigidbody.teleport(...)`, or physics puts it back (50 m became 8.5 m two frames later). Held: `app.render()` afterwards | [ran] |
| 3 Save | see below | |
| 4 Drag | The engine's own `TranslateGizmo`, `RotateGizmo`, `ScaleGizmo`: `const layer = Gizmo.createLayer(app); const g = new TranslateGizmo(cam.camera, layer); g.attach(entity)`, events `transform:start`, `transform:end`. From `virtual:daichi-engine`, only when `app instanceof AppBase`. Held, call `app.render()` on each pointer move | [ran: translate] |
| 5 One scene alone | Only for JSON scenes (Editor downloads): `app.scenes.loadScene(url, cb)` in an empty app. Not planned | [doc] |

**Where a change can be saved**

| Scene lives in | File | Who writes |
|---|---|---|
| TypeScript or JSX | `new Entity(...)`, `setPosition(...)`, often in a loop or from a formula | the **agent**: "Ask the agent" with the entity's name and old and new values. No automatic rewriting |
| numbers in `*.tuning.json` | the file | Daichi, today |
| Web Components | attributes in `index.html`. Setting the attribute on the live element changes the entity at once [ran], and an element's `.entity` ties the two together | Daichi could: it needs to know which tag. Later, step 8 |
| Editor download | `src/data/scenes/<name>.json`, entities by GUID | Daichi could; `is_editable` (`crates/core/src/daemon/edits.rs`) allows only Daichi's own file kinds. The next download overwrites it. Not planned until someone asks |

Until saving exists, **say so in the inspector**: "Shown in the running game only. Ask the agent to keep it." Do levels 1 and 2 first, then 3 with that note.
Script fields are shown without ranges: `/** @attribute */` comments aren't in the running code. Classic scripts (`attributes.add`) have them, in `Script.attributes`.

## 7. Everything an agent and a user can do

1. **New game:** `npm create playcanvas@latest . -- -f engine -s blank -y --keep` [doc: its README]. `--keep` is needed because the folder already holds `.daichi`; it replaces no files. Needs Node 22.23.2 or newer; this PC has 22.23.0, so **it was not run here**. Or `npm i playcanvas vite` and two files.
2. **Existing game:** opened as is; the engine is read from `package.json`. Nothing is written into the game.
3. **Set-ups:** section 3. JavaScript or TypeScript makes no difference. pnpm and workspaces: `this.resolve` in the plugin finds the engine from the game's root [think].
4. **Editor open at the same time:** no clash, they share nothing. Changes made there don't arrive here; say so.
5. **Engine missing or another version:** without `node_modules` the run fails as today. 2.22 to 2.25 ran. 1.77 LTS has no hook; asking the engine should do [think].
6. **First open:** Vite bundles the engine once, then keeps it; there is no import step like Unity's [ran].
7. **Code edited while running:** the page reloads and the link is back in 0.4 to 0.6 s [ran]. Its Scenario runs again when it was a fresh start. Without a reload: a script with `swap(old)`, registered with `app.scripts.add(Class)`, and `import.meta.hot.accept((m) => app.scripts.add(m.Class))` [ran].
8. **Doesn't compile:** Vite's red overlay; the fix links again [ran]. **Crash at boot:** in the console [ran]. **Endless loop:** the page hangs, as in any web game; Restart.
9. **A file the user is looking at changes:** the page reloads; the entity selection is lost for code-made entities (new GUIDs).
10. **Several agents, several games:** as today; nothing here is global.
11. **The agent looks by itself:** its own browser, or `daichi show`; the page works without the link [ran].
12. **Scenario renamed or deleted:** as today; the page asked for it answers `ok: false`.
13. **30 s load, Scenario picked early:** waits for the first frame without a limit; quick jump opens a fresh page once [ran].
14. **App late, twice, thrown away:** covered [ran], except two at once on engines before 2.23.
15. **Another Scenario before the first is done; the same again:** `Superseded` and fresh pages, as today.
16. **Throws, hangs, unknown:** throws [ran]. A hang on a fresh page never answers, in every engine.
17. **Save, server, random:** `localStorage` is the game's; `Math.random` is seeded in takes and the play check.
18. **Pause during anything:** section 4. During loading: the clock stops, downloads go on.
19. **The game's own pause, scale or fixed step:** untouched [ran].
20. **Config every frame, at boot, in a list:** section 4.
21. **User drags while the agent edits the file; undo; reset:** the daemon's job, unchanged.
22. **Slow, failing, scene-loading action:** an unknown one answers with words [ran]; 30 s limit as today.
23. **Several screens, turned, high density:** [ran] four copies. Set `device.maxPixelRatio = Math.min(devicePixelRatio, 2)`, else a 3× phone draws nine times the pixels of a 1× screen.
24. **Touch, keys, pads, pointer lock, text, sound needing a click:** touch and keys [ran], pointer lock [ran]. Pads are the browser's. The frame allows autoplay; elsewhere the engine starts its sound at the first click by itself.
25. **Hidden and back:** Daichi pauses it. The engine also suspends its own sound when the page hides; held, it stays silent on return [ran].
26. **Daichi restarts:** back in 0.5 s, state kept [ran]. **The game restarts:** a new page, a new hello.
27. **Picture, clip, strip:** section 4.
28. **Old and new:** section 4.
29. **Multiplayer, local server, login:** a second program in `run`, as today. A held page doesn't answer its server; long pauses can drop the connection.
30. **Release:** web by `vite build`, checked [ran]. Android, iOS, desktop: the same wrappers as other web games.
31. **Daichi uninstalled:** nothing in the game refers to it.
32. *PlayCanvas only:* **`addComponent` returns `null`** when the system isn't in `AppOptions.componentSystems`. In dev the console says `addComponent: System 'sound' doesn't exist` [ran]; a release build says nothing [doc].
33. *PlayCanvas only:* **physics without Ammo** has no world to step (`rigid-body/system.js` makes one only when `Ammo` is loaded) [doc]. Its files go in `public/ammo/`.
34. *PlayCanvas only:* **splats, VR, AR:** splats draw like anything else [think]. VR and AR need the real browser.

## 8. The other tabs

| Tab | What differs |
|---|---|
| Animation, characters | Daichi's rigs have no PlayCanvas player. 3D characters are GLB files with an `anim` component. Later: play a rig as a `sprite` or mesh, like the PixiJS plan |
| Feel | `*.feel.json` has no player here. Effects are scripts listening to `app.on("moment")`. Put their numbers in a tuning file and a chapter per effect in `vfx/` |
| UI | `element` and `screen` components, or HTML over the canvas. `*.screen.json` isn't drawn: `daichi content add` says the game lists none of the engines it has a loader for (`engine_of`, `crates/engine/src/loader.rs`), which is right |
| Sound | the `sound` component; slot names become `sound:<name>` |
| Assets | GLB with Draco or Meshopt, Basis textures, WAV, MP3, OGG. Asset files are in `public/`, by relative path (`base: "./"` in the starters) |
| Code | works; unlinked only if the run command isn't plain Vite |
| Build and release | `crates/build/src/builder/web.rs` builds any `package.json` with a `build` script. A game is 1 to 2.5 MB of JavaScript, plus 1.2 MB for Ammo |
| Studio, Testing, Retention, Releases | nothing special; Retention marks need the runtime, as for any plain game |

## 9. What the agent is told

Draft of the `daichi-engine` skill for PlayCanvas. Its app, script, physics, numbers and moment code ran as written.

````markdown
---
name: daichi-engine
description: Load before writing code for this game. How a PlayCanvas game is laid out, run, seen and tuned in Daichi, and the traps of the engine.
---

# PlayCanvas in Daichi

The game is plain PlayCanvas 2 with Vite. Daichi adds nothing to it and needs nothing from it.

## Layout

- `index.html`: the page. With Web Components the scene is here too (`<pc-app>`, `<pc-entity>`).
- `src/main.ts`: makes the app and the scene. `src/scripts/`: one `Script` class per behaviour.
- `src/*.tuning.json`: every number worth changing.
- `public/`: models, textures, sounds, `ammo/`. Load them with relative paths (`./models/hero.glb`).
- `.daichi/scenarios/`, `.daichi/actions/`: for Daichi only; the game never imports them.

A new game: `npm create playcanvas@latest . -- -f engine -s blank -y --keep` (`--keep`: the folder isn't empty; needs Node 22.23.2). Its `AGENTS.md` and skills are PlayCanvas's own; use them.

## The app

```ts
const device = await createGraphicsDevice(canvas, { deviceTypes: ["webgl2"] });
device.maxPixelRatio = Math.min(devicePixelRatio, 2);
const o = new AppOptions();
o.graphicsDevice = device;
o.keyboard = new Keyboard(window);
o.mouse = new Mouse(canvas);
if ("ontouchstart" in window) o.touch = new TouchDevice(canvas);
o.elementInput = new ElementInput(canvas);   // buttons need it
o.soundManager = new SoundManager();
o.componentSystems = [CameraComponentSystem, LightComponentSystem, RenderComponentSystem, ScriptComponentSystem /* … */];
o.resourceHandlers = [TextureHandler, ContainerHandler, AudioHandler /* … */];
const app = new AppBase(canvas);
app.init(o);
app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
app.setCanvasResolution(RESOLUTION_AUTO);
addEventListener("resize", () => app.resizeCanvas());
app.start();
```

`addComponent("x")` returns `null` when `x`'s system isn't in `componentSystems`; in dev the console says `System 'x' doesn't exist`.
`new Application(canvas)` has them all and is larger.

## Behaviour

```ts
export class Spinner extends Script {
  static scriptName = "spinner";
  speed = 90;
  update(dt: number) { this.entity.rotate(0, this.speed * dt, 0); }
}
entity.addComponent("script");
entity.script.create(Spinner, { properties: { speed: 120 } });
```

- Move things with `dt`. Pause, slow motion and frame by frame then work by themselves.
- Give every entity that matters a clear `name`: Daichi's scene list and Scenarios find it by name.
- The game's own pause is `app.timeScale = 0`. Daichi's pause is separate.
- Character controllers, camera controls and effects come with the engine in `playcanvas/scripts/esm/`. Look there first.

## Physics

Needs Ammo in `public/ammo/`. Before making the app:

```ts
WasmModule.setConfig("Ammo", { glueUrl: "./ammo/ammo.wasm.js", wasmUrl: "./ammo/ammo.wasm.wasm" });
await new Promise<void>((done) => WasmModule.getInstance("Ammo", () => done()));
```

Add `RigidBodyComponentSystem` and `CollisionComponentSystem`. Move a dynamic body with forces or
`rigidbody.teleport(x, y, z)`; `setPosition` is undone by the next step.

## Numbers

```ts
import player from "./player.tuning.json";
this.entity.rigidbody.applyImpulse(0, player.values.jump.power, 0); // read when used
```

A drag in Play changes this same object at once. A number copied at start (`const s = player.values.speed`, or put into
`addComponent`) doesn't follow: read it in `update`, or set it again there. No loader is needed.

## Scenarios and Actions

`run` gets the app:

```ts
import type { AppBase } from "playcanvas";
export const name = "Ball about to land";
export const inputs = { height: { type: "number", label: "Height", default: 3 } };
export async function run(app: AppBase, daichi, { height }) {
  const ball = await daichi.until(() => app.root.findByName("ball"), "the ball");
  ball.rigidbody.teleport(0, height, 0);
  await daichi.settled();
}
```

- `daichi.tap(app.root.findByName("play-button"))` or `daichi.tap("play-button")` taps a button or a thing in the world.
- `daichi.settled()` waits for one-shot `anim`, `sprite`, particles and the engine's `tween.js`. For falling bodies, GSAP or movement
  of your own, wait for the state: `daichi.until(() => ball.getPosition().y < 1)`.
- `daichi.happened("sound:coin")` is the sound slot's name; `"scene:cave"` is a scene file's.

## Moments and effects

Announce a big beat with a plain event, and let the effects listen:

```ts
app.fire("moment", "win", player.getPosition());
app.on("moment", (id, at) => { if (id === "win") confetti(at); });
```

Daichi notes it and can fire the same event to preview it.

## UI and sound

- Buttons: a `screen` entity, a child with `element` (`useInput: true`) and `button`; `entity.button.on("click", …)`. Or HTML over the
  canvas; that is not in Daichi's pictures of the canvas.
- Sounds: one `sound` component with named slots; `entity.sound.play("coin")`. Browsers stay silent until the first tap; the engine handles it.

## Look at it

Play, or `daichi show`. The backquote key opens PlayCanvas's own Inspector in projects made with `create-playcanvas`.
````

## 10. Changes in Daichi, file by file

| File | Change | Phaser |
|---|---|---|
| `runtime/src/link/{clock.js,page.ts,web.ts,client.playcanvas.ts}` | new | never loaded |
| `runtime/src/link/virtual.d.ts` | declare `virtual:daichi-engine` | types only |
| `runtime/src/vite/link.ts` | `engineOf`, `clientFile`, `transform`, `virtual:daichi-engine`, the clock tag; each behind `playcanvas` | `uses("phaser")` is asked first, same answer as today |
| `crates/engine/src/runtime-vite.js` | made again with `npm run build:lint -w @daichi/runtime`; a test fails when it is stale | |
| `runtime/src/core/link.ts` | `Link.onReopen?: () => void`, called when the socket opens a second time; types: `hello.can`, `props.fields`, a `set {id, key, value}` message | nobody sets it, so nothing runs |
| `runtime/package.json` | `playcanvas` as a dev dependency, for types | not shipped code |
| `crates/project/src/config.rs`, `init.rs` | `Engine::PlayCanvas` (`"playcanvas"`), label, detection after Phaser and Three | order kept |
| `schemas/project.schema.json` and the copy in `runtime/schemas/`; `npm run gen:types` | the new value | |
| `crates/cli/src/main.rs:549` | `"playcanvas"` | |
| `apps/web/src/app/Welcome.tsx:182` | the label | |
| `crates/core/src/daemon/procs.rs` `with_link_env` | `cmd.env("BROWSER", "none")` | only stops a dev server's extra browser window; can be limited to other engines |
| `apps/web/src/areas/play/CodeInspector.tsx` or a small sibling | draw `props.fields` when they come; send `set` through `link.send` | only when `fields` is there |
| `crates/engine/src/engines/` (README part 7) | `playcanvas.rs`: detection, defaults, the skill of section 9 | |

`crates/core/src/daemon/link.rs` keeps the whole `props` message already (line 276). `runtime/src/phaser/*`, `editor/phaser.ts`, `link/client.ts`, `client.three.ts` and `stage/main.ts` don't change.

## 11. Steps

1. **A PlayCanvas game plays, pauses and talks.** `clock.js`, `page.ts`, `web.ts` with `greet`, transport, console, `perf`, `capture`; `client.playcanvas.ts` with finding the app; the plugin; `BROWSER=none`.
   *See:* the platformer starter in Play. Pause, step, 0.25×, 4×. Save code while paused: it reloads. No browser window. A Phaser and a Three.js game act as before; all runtime tests pass.
2. **Engine in the project.** `Engine::PlayCanvas`, schema, CLI, label. *See:* a new project says PlayCanvas in Settings; a script-tag page with `"engine": "playcanvas"` links.
3. **Scenarios, Events, Actions, the toolkit, Moments, takes, the play check.** *See:* section 5's list with a button, a one-shot animation, a burst and a sound; a game that takes 20 s to load; `daichi show` of a Scenario; old and new side by side.
4. **Configs.** The in-place change. *See:* drag a number in a list while the game runs; Reset; save while paused; the build has no Daichi in it.
5. **The skill** (section 9). *See:* an agent makes a small game from an empty folder, with a Scenario and a tuned number, without being told more.
6. **Daichi restarts under the game.** `onReopen`. *See:* restart the daemon while paused; the game is listed as paused and Play works. Then the same with Phaser, to see it is as before.
7. **Scene view 1, 2 and 3 without saving.** Tree, rects, pick, `props.fields`, `set`, the note that it isn't kept. *See:* click the button and a box; change a script's number; a moved body stays; 2,000 entities stay at 60 fps.
8. **Later, only if wanted:** drag with the engine's gizmos; saving to Web Components' HTML; touch events for `tap` on phones.
9. **Try what couldn't be tried** (section 12) on a machine with WebGPU, and with one real Editor download.

## 12. Risks and open questions

- **WebGPU pictures.** The software adapter failed inside the engine. If `toDataURL` is empty on a real one, take the picture in `frameend` of a real frame instead. Web Components and the Editor may choose WebGPU by themselves, so test this early.
- **Editor downloads** in npm form were never opened here: they need an account, and PlayCanvas calls the format a work in progress.
- **The official hook** has `protocol: 1`. If it changes, asking `getApplication()` still finds the app.
- **`_controller.activeState` and `_tweenManager`** are private. Guarded with `?.`, a change only makes `settled` return sooner.
- **Holding timers** also holds a library's own (a chat, a socket's heartbeat). Long pauses can drop a multiplayer connection.
- **Not tried:** the `create-playcanvas` command itself (its files were unpacked and run instead), 1.77 LTS, a CDN page, `<video>`, VR, gamepads, macOS and Windows, the real Daichi app (the other end was a stand-in speaking the same messages), H.264 clips.
- **Question for the owner:** do users bring games made in PlayCanvas's online Editor? If so, step 9 comes before step 7.

## 13. What I need from the shared part

**One web client for Babylon.js, PixiJS and PlayCanvas, not one file.** Three layers:

1. `clock.js`: the page's time, sound and CSS. Knows no engine. **Inline and classic**, because script-tag games start before any module, and some engines keep `performance.now` when they load.
2. `web.ts`: everything Daichi says and hears. Knows no engine.
3. `client.<engine>.ts`: `WebGame` from section 5, about 250 lines each.

The other two plans came to the same split with other file names (`clock.page.js` / `page.ts`). Whoever builds first picks them. Phaser and Three.js keep their own clients. My wishes for the shared files:

- **Connect at page load and say `hello` twice** (empty version, then the real one). Boot crashes and pause-while-loading then work, and an old tree is cleared at once. The Babylon plan connects only when the game is up; the cost of connecting early is that the "Starting…" note goes away while the game still loads.
- **Real timers by the plugin's `transform`**, not by a new `core/real.ts`: no change in files Phaser uses, and it covers Vite's own client, without which a held page misses code changes [ran].
- **Numbers without a loader:** the in-place change of the imported JSON [ran] makes `loader.web.ts` unnecessary for any Vite game.
- **`Link.onReopen`**, optional.
- **`BROWSER=none`** for programs Daichi starts.
- `can` here: `pause`, `step`, `speed`, `scenario`, `action`, `config`, `moment`, `capture`, `record`, `replay`, `mute`, `tree`, `rects`, `pick`, `props`, `set`. Not `safe`, `watch`, `restart`, `move`, `open`.
- A `set {id, key, value}` message and `props.fields`; the README names `set` but not its message.

**Corrections to the README**

- "Starting", 3: the link is added only when the game does **not** depend on `@daichi/runtime` (`!runtime.wired`, `crates/core/src/daemon/procs.rs:649`); such a game brings its own.
- "Scenarios": the 5 s and 8 s are for a quick jump. The Scenario in a fresh page's address has 15 s to be registered (`OPEN_MS`, `runtime/src/core/runtime.ts:182`).
- "Pause, step, speed": Speed doesn't reach a plain Three.js game's own loop; `timescale` sets only Daichi's loop (`runtime/src/three/devlink.ts:418`).
- "Messages": after Daichi restarts, no client says `hello` again (`runtime/src/core/link.ts`, `ws.onopen`), Phaser's included.
- `vite --open` in a game's script opens the user's browser on each start; `dev_command` (`crates/engine/src/runtime_pkg.rs:258`) keeps the flag.
