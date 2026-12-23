# Cocos in Daichi

Plan for Cocos Creator 3.8 (the version most games are made with) and Cocos 4 (the new open one). Builds on [README.md](README.md).
23 December 2026. Nothing here is in Daichi yet, but the parts marked **[ran]** worked in a test set-up on this PC.

**[ran]** = we ran it here. **[doc]** = official docs or the engine's source. **[think]** = not proven; the step that uses it has a test.

> **Read [pattern.md](pattern.md) first; it wins.** What this plan found out about the engine stands. How it joins Daichi (its own clock and
> client files, `Engine::…` in Rust, `can` in `hello`) is replaced by an engine pack and the kit: pattern, section 9.

## 1. In short

- Cocos games are web pages when they are played in a browser, so **Play can do everything it does for Phaser**: Scenarios, live Configs, Actions, pause, step, speed, pictures, clips.
- **New games: Cocos 4.** It is free, open, and works without its editor and without an account. An agent can make a whole game with it. After a code change the game is back on screen in about 1 second [ran].
- **Games made in Cocos Creator 3.8** work too, but the user's own Creator must be open beside Daichi. We could not try this one: Creator runs only on Windows and Mac and needs a Cocos account.
- **Scene view:** clicking things and reading their settings works from the running game. Changing and saving scenes works through Cocos's own tools, never by rewriting its files ourselves.
- Won't work: 3D models (FBX files) on a Linux PC, because Cocos ships that converter only for Windows and Mac. Old Cocos 2 games only show; no panels.
- **Never open a Creator 3.8 game with the Cocos 4 tools in place: it rewrites the game's files** [ran]. Daichi must not do it by itself.
- Hard part: Cocos 4 is a beta (4.0.0-beta.4, 21 December 2026). Some of what we use isn't a promised, stable part of it.

## 2. What we checked

| Fact | How sure | Where |
|---|---|---|
| Newest stable: Creator/engine **3.8.8**, 16 Dec 2025. Engine is MIT; the Creator editor has its own licence and needs a login | [doc] | github.com/cocos/cocos-engine/releases, cocos.com/en/creator-download |
| **Cocos 4**: 4.0.0-beta.4, 21 Dec 2026, MIT, engine only. The new editor is a separate product, PinK | [doc] | github.com/cocos/cocos4 |
| **cocos-cli** 0.2.0-beta.4, 21 Dec 2026, MIT, Node 22.17+. Installed from a git checkout | [ran] | github.com/cocos/cocos-cli |
| **Trap:** `cocos-cli` on npm (0.1.25, 2017) is another, unrelated program | [doc] | npm registry |
| Cocos 2.x: "updates ceased in 2023"; last tag 2.4.16 | [doc] | docs.cocos.com/creator/2.4/manual/en |
| Creator 3.8: Windows and macOS only; its command-line build "still needs the GUI environment"; exit 36 = built, 32 and 34 = failed | [doc] | 3.8 manual, publish-in-command-line |
| Creator's preview is a web server inside the editor, with a page template the project can replace (`preview-template/`) | [doc] | 3.8 manual, editor/preview/browser |
| The CLI makes a 2D project, scenes, scripts, `.meta` files and web builds with no window and no account | [ran] | CLI 0.2.0-beta.4 + engine 4.0.0-beta.4, Linux |
| Everything in section 4 marked [ran] | [ran] | same, Chrome headless on an RTX 5090 |
| The engine's loop file is the same in 3.8.8 and 4.0.0-beta.4, and the inner names in section 12 exist in both | [doc] | source of both, compared |
| A 3.0 tutorial opened with the CLI: 53 files rewritten, `creator.version` became `"unknow"`, its 3D shapes not drawn (Linux) | [ran] | official tutorial project, on a copy |
| Creator 3.8 itself, its preview behind our proxy, its extension messages | **not tried** | needs Windows or Mac and an account |

## 3. How Cocos games are made

A Cocos game is scenes (`.scene`, JSON) and prefabs under `assets/`, with TypeScript components attached to nodes. Every file has a `.meta`
beside it with a UUID, and scenes point at scripts and pictures **by UUID, not by path**. The engine is loaded at run time through SystemJS;
there is no Vite and no `index.html` of the game's own.

| Kind | How Daichi knows | Support |
|---|---|---|
| Cocos 4 project (CLI) | `package.json` `creator.version` starts with `4`, or `settings/cocos.config.json` exists | **first**: Daichi's dev server on the CLI |
| Creator 3.x project | `package.json` has `creator.version` `3.x` and there's an `assets/` folder | second: the user's Creator preview behind Daichi's proxy; or a web build behind the proxy |
| A web build folder only | `application.js` and `src/settings.json` | plays through the proxy [ran] |
| Creator 2.x | `project.json` with `"engine": "cocos-creator-js"` and `version` `2.` [think] | shown as a page, no panels |
| Cocos2d-x (C++/Lua), native only | none of the above | not supported, and says so |

- The language is TypeScript; JavaScript components work too. For a game in a subfolder, all paths below are from that folder.
- **Which first and why:** Cocos 4, because an agent can make and run a whole game with no window, no account and no Windows PC. The same client works on 3.8, so
  the second route mostly adds the proxy.

## 4. Play, piece by piece

### How our script gets into the page

This is the question for every web game that isn't Vite. The answer is one small program Daichi runs in front of the game's own server, or in front of a folder of
files: **the link proxy** (`web-link.cjs`, no dependencies, 170 lines). It adds two script tags after `<head>`, answers `/@daichi/*` itself, and passes
everything else through, WebSockets too.

| Way | Good for | Verdict |
|---|---|---|
| **Link proxy** | Creator's preview, webpack, Parcel, a build folder, any web server | the shared answer. [ran] on a build folder and in front of a live dev server, live reload included |
| **Our own dev server on the CLI** | Cocos 4, where no server serves a game page yet | the main way for Cocos 4 [ran] |
| Preview template (`preview-template/index.ejs`) | Creator 3.8 | not used: a file in the user's project, one per version of Creator, and it can't put a script before Creator's own |
| Build template | builds | no: it would end up in the release |
| Script in the game | anything | no: rule 5, and it would run too late to hold the clock |
| Creator extension | Creator 3.8 | later, only for Scene view |

Two rules we learned by failing:

- **Add the tags only when the answer has a `<head>` tag.** The CLI answers small text requests (`/query-extname/<uuid>`) as `text/html`. With the tags in those,
  every picture failed to load [ran]. Creator uses the same packer, so expect the same there.
- **The hold script must be a plain script, first in `<head>`.** Cocos takes its copies of `requestAnimationFrame` and `Math.random` when it loads.

### Start, ready, stop

- **Today:** `start_proc` runs the command; a Vite command gets Daichi's config.
- **Cocos 4:** `"client": { "cmd": "cocos start-mcp-server -j .", "port": 7460 }`. The command is Cocos's own and works without Daichi. Daichi sees it starts with
  `cocos start-mcp-server` and runs its own server instead, which does the same **and** shows the game:
  `node .daichi/local/link/web/cocos-server.cjs --port 7460`. One program then gives the game page, the agent's Cocos tools (`/mcp`) and the scene tools.
- **Creator 3.8:** `"client": { "cmd": "", "port": 7461, "link": "http://localhost:7456" }`. `link` is new (section 13): Daichi runs the proxy on `port`, in front
  of that address. While Creator is closed the page says so and tries again every second. 7456 is Creator's port in the 2.4 docs; in 3.8 take the one Creator shows at the top of its window.
- **A build folder:** `"link": "build/web-mobile"`.
- **Times [ran]:** first ever start 26 s (it imports the engine's own pictures), next starts 5.5 to 7.5 s, page to `hello` 0.6 to 1.1 s, page to first scene about 1.5 s.
- **Ready** is the port answering, as today. `hello` comes when the engine has loaded, `status` and `tree` when the first scene is up.
- **Goes wrong:** a project with no scene makes the CLI throw `PreviewNotReadyError`. We catch it and keep running [ran]. `settings.json` then answers 503, and `cocos-boot.js` must show "No scene yet" there.
- **Goes wrong:** a big project imports for more than 3 minutes; `watch_port` (`procs.rs`) stops looking after 180 s. See section 13.
- **Stop** ends the process group, as today. The CLI's scene worker is a child of it and goes too: nothing was left after a stop [ran].
- **Test:** a `cocos create -t 2d` project with a scene plays; Stop leaves no `cocos` process; a project without a scene shows the note and starts by itself when a scene is added.

### The picture, mute

- Mute: as today, the frame mutes.
- The page in the frame, as today. The canvas fills it. WebGL (`renderMode: 2`), because that works in every browser and headless.
- Cocos draws at most at 2× density: on a 3× phone an 844 px wide canvas is 1688 px, not 2532 [ran]. Code must use `canvas.width`, never `innerWidth * devicePixelRatio`.
- In Creator's preview the page also has a toolbar and a device frame. With `?daichi=` the client hides everything beside the path from `<body>` to `#GameDiv` and lets that
  path fill the page, then fires `resize`. It goes by the element's id, because the toolbar's own names aren't documented. **Not tried.** Test: the game fills the frame and `tap` hits.

### Input

- The browser's own. Cocos listens for keys **on the canvas only**. Until it has focus, keys are lost [ran]. The player's first click gives focus; `press` focuses it first, so it works before any click [ran].
- Where the page has touch, Cocos turns touch points with a turned page but not mouse points. So `tap` sends **touches** when `sys.hasFeature(INPUT_TOUCH)`, else mouse [ran both].
- While held, the player's own clicks and keys must be stopped: Cocos handles a click at once, even paused, and the button fires [ran]. The hold script stops them; scripted ones pass.
- Text fields (`EditBox`) put a real `<textarea>` over the canvas; typing works [ran]. Pointer lock and gamepads: as in any page [think].

### Devices, turning, safe areas

- The frame's size is the device, as today. Resizing works, and `tap` and boxes stay right at 1×, 2× and 3× [ran].
- **Turned games.** When the project is landscape only and the phone is held upright, Cocos turns the whole page 90° with CSS (`#GameDiv { transform: rotate(90deg) }`), only on phone
  browsers. The canvas is then 1688×780 in a 390×844 page. Boxes stay in canvas pixels; a point on the page is `x = left + (1 − v)·width`, `y = top + u·height`, where `u`, `v` are the point's
  share of the canvas [ran].
- **Safe areas work live.** Cocos reads four CSS variables on `<html>`: `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left`. Set them from `?safe=` and the `safe` message, then call
  `updateArea()` on every `SafeArea` component [ran: 47 px top, 34 px bottom moved the area].

### Pause, step, speed

We measured what each kind of stop does over one second [ran, 4.0.0-beta.4]:

| | `update`, tweens, `schedule`, animation, 2D physics, particles | Drawing | `setTimeout`, `setInterval` | Promises | Sound |
|---|---|---|---|---|---|
| `director.pause()` | stop | goes on | go on | go on | goes on |
| `game.pause()` | stop | stops | go on | go on | `play()` stops; `playOneShot` goes on |
| `scheduler.setTimeScale(0.25)` | only `schedule` slows | | no | no | no |
| **Daichi's hold** | **stop** | **stops** | **stop** | wait for what they wait on | **stops, same place after** |

- **Pause:** Daichi's hold script, not the engine's own. The game may use `game.pause()` for its own menu, and that must keep working on top.
- **Step:** the clock moves 1/60 s, timers due run in order, one frame. One step = one `update` of 16.7 ms; ten steps = ten updates and 167 ms [ran].
- **Speed:** wrap `game._calculateDT`. 0.25× and 4× are right for tweens, animation, particles and physics. **Physics needs more:** at 4× it stays at 1× until
  `PhysicsSystem2D.instance.maxSubSteps` (and `PhysicsSystem`) is raised by the same factor [ran]. `schedule` runs at most once per frame. Timers and sound keep real speed.
- Pause while loading: the scene stays empty while held and loads after Play [ran]. A hidden tab draws nothing and goes on when shown [ran].
- **Can't be stopped:** a download in flight, Web Workers, server messages.
- **Test:** a scene with a tween, an `Animation`, a falling 2D body, particles, `schedule`, `setInterval` and music. Pause 1.5 s: nothing moves. Ten steps: exactly ten updates. 0.25× and 4×.

### Start over

- Reload the page, as today. It is the only sure clean start: `director.loadScene` in place resets the scene [ran: `hp` back to 100], **but persistent nodes and the
  scheduler's time scale stay** [ran], and so do statics in the game's modules, `input` listeners and singletons.
- `restart-scene` does `probes.restartScene()` if the game registered one, else `director.loadScene(<current>)`.

### Scenarios on a fresh start

- **Today:** `import.meta.glob` finds `.scenario.ts`. Cocos has no such thing.
- **Here:** the scenario files stay in `.daichi/scenarios/` and stay TypeScript. They are never under `assets/`, so Cocos never compiles them and they can't be in a release.
  The browser gets each one as a module from `/@daichi/mod/<file>`: Node takes the types out (`stripTypeScriptTypes`, `mode: "transform"`), and we rewrite the imports.
- **The one thing that matters:** `import { tuning } from "../../../assets/scripts/Tuning"` must give **the game's own running copy**, not a second one. So each import of a game file becomes
  a lookup in the page's SystemJS:

  | Page | Module id of `assets/scripts/Hero.ts` | |
  |---|---|---|
  | dev server (CLI) | `file:///<project>/assets/scripts/Hero.ts` | [ran] |
  | build | `chunks:///_virtual/Hero.js`, found by the script's UUID in the bundle | [ran] |
  | Creator's preview | expected to be the dev form (same packer) | [think]; print `[...System.entries()]` in step 5 |

  Two files with the same name can't be told apart by name in a build, which is why we go by UUID.
- `import … from "cc"` is the page's engine. Files in `.daichi/` import each other. **Other packages don't work** in a Scenario, and the error says which.
- **Never ask SystemJS for a module of a bundle that isn't loaded yet.** It tries to download `chunks:///…` and the **game itself** then breaks [ran]. So: wait for the first scene, then wait until
  the module is there (up to 10 s), then import.
- `run(cc, daichi, inputs)`: the first argument is the engine module, where a Phaser Scenario gets the game. `cc.find("Canvas/Hero")`, `cc.director.loadScene(…)`.
- Times: fresh Scenario ready in 0.6 to 0.9 s on the dev server; about 2 s on a build, which shows its splash screen first [ran].
- **Goes wrong:** a component's `start()` runs on the first frame, and tuning files load later. The Scenario waits: `await daichi.until(() => tuning.hero)`.
- **Scene of a Scenario:** the game starts on the start scene. A Scenario for another one does `await new Promise((ok) => director.loadScene("Boss", ok))`.
- **Test:** a Scenario imports a game module, changes it, and the game shows the change, on the dev server and on a build.

### Quick jump, chapters

As in Phaser, through the same `registerScenarios`: a quick jump was answered in 30 ms, a chapter is `<id>.<chapter>` [ran]. A Scenario of a game with persistent nodes leaves `quickJump` off, because they stay.

### The toolkit

| | Here |
|---|---|
| `until`, `frames` | a frame is `director.once(DirectorEvent.END_FRAME)` |
| `settled` | busy while a tween with an end runs (`TweenSystem.instance.ActionManager`, endless ones left out) or a clip that doesn't loop plays. Idle 70 ms, a 0.5 s tween 566 ms [ran]. Not seen: Spine, particles, Marionette |
| `happened("sound:coin")` | we note `AudioSource.play` and `playOneShot` by the clip's name [ran]. Also `scene:<name>` |
| `tap(node)` | a node, a component, or a path as `cc.find` takes it. Its middle, turned if the page is turned |
| `press("Space")` | focuses the canvas first |
| `step` | as today |

### Events and Actions

As today, through `registerActions`; `run(cc, inputs, daichi)`. An Action that calls `director.loadScene` ends when its promise does [ran for plain ones].

### Configs

- Files: `assets/resources/tuning/<id>.tuning.json`. Cocos loads JSON as a `JsonAsset`; the `resources` folder is always in the build and is loaded by path.
- The game reads it with a few lines of its own (Daichi's guide shows them, section 9) and **keeps the object the asset holds** (`asset.json`), reading values when it uses them.
- **Live:** `patch` changes that same object in place (`patchInPlace`), so every reader sees it. Answered `applied, level: "now"` [ran].
- A tuning file not loaded yet: the change is kept and applied when the asset arrives, by wrapping `assetManager.assets.add` [ran].
- **Which asset is which file:** the UUID in `<file>.meta`. The dev server and the proxy send that list to the page.
- **On disk, saving a tuning file doesn't reload the game** (the server skips `*.tuning.json`) [ran]. In Creator's preview its own reload may fire on save [think]; test in step 5.
- **Goes wrong:** a value copied at boot (`this.speed = tuning.hero.values.speed`) doesn't change. Say so in the guide; `apply: "restart"` on the knob, as for Phaser.
- **Goes wrong:** a list in the file: indexes stay as in Phaser, `patchInPlace` handles them.
- Reset, undo, drafts: as today, all in Daichi.
- **Where a new file goes:** `file_of` (`crates/engine/src/configs.rs`) picks `src/tuning`, else `tuning/`. For Cocos it must be `assets/resources/tuning/`, else the game can't load it.

### Watches

`globalThis.daichi?.watch("speed", () => this.speed, { unit: "px/s" })` in a component. The client puts `globalThis.daichi` there before the first scene. `?.` keeps the release build safe [ran].

### Moments

`.feel.json` has no player in Cocos. The guide says: make effects as prefabs and clips the Cocos way, and a VFX Scenario shows each. `moment` isn't in `can`. Feel numbers can be tuning files.

### Console, errors, speed numbers

- `captureConsole` and page errors, as today. An error in a component reaches Daichi with its stack [ran]. The stack names compiled files (`/scripting/x/chunks/27/….js`), with the class name in it.
- `perf`: frames counted on `DirectorEvent.END_FRAME`, `draws` = `director.root.device.numDrawCalls`.
- **A script that doesn't compile:** the page keeps the old game, the error goes to the console, and the page reloads by itself once it's fixed [ran].

### Pictures and clips

- Picture: at the end of a frame, `canvas.toDataURL()`. While held: `director.root.frameMove(0)` draws the scene again without moving it, then the same [ran: 0 frames moved].
- Clips: `record` start and stop gives the mp4 pieces [ran].

### Frame by frame

`daichi show` opens the page in Chrome with its own clock (`show/clock.js`). The game starts under it and a Scenario runs [ran: ready after 400 to 600 frames of that clock, 1.3 to 1.9 s]. Nothing to change.

### Old and new side by side

Same seed, same input: both runs had the same numbers [ran]. `Math.random` isn't enough: Cocos's own `cc.random()` keeps a copy of `Math.random` from when the engine loaded. Call
`cc.math.setRandGenerator(seeded(n))` too. Take: recorded in page pixels, so the two copies must have the same size, as today. Box2D and Bullet are deterministic for the same steps on one PC [think].

### Reconnecting

`Link` reconnects by itself, but doesn't send `hello` again [ran]. The client sends `hello`, `scenarios`, `status`, `tree` again when the socket reopens; needs `onReopen` (section 13, also asked for in pixijs.md).

### Several copies at once

Six pages at once from one dev server: all up in 2.8 s [ran]. Use socket.io over WebSocket for reload, not SSE: a browser allows only six open connections per host.

### How the agent runs and sees the game

- `daichi run list` gives the port. The page opens in any browser without Daichi: `http://localhost:7460/?daichi=game`. A Scenario: `&scenario=hurt` [ran].
- Cocos's own tools are on the same port, `/mcp`: 105 tools for scenes, nodes, components, assets and builds. An agent can call them with a 15-line script or add the address to its MCP settings.
- Its own browser needs WebGL: `--use-angle=vulkan --ignore-gpu-blocklist`.

## 5. The add-on

**Nothing goes into the game.** Everything is in `.daichi/local/link/web/` (per PC, never committed), written by Daichi before each start and replaced when Daichi updates, like `ensure_link` does for Vite.

| File | What | Shared? |
|---|---|---|
| `hold.js` | holds the page: frames, clock, timers, sound, the player's input. Plain script, first in `<head>` | any web engine |
| `web-link.cjs` | the proxy: `--port`, `--project`, `--to <address or folder>` | any web engine |
| `mod.cjs` | turns a Scenario or Action into a browser module whose imports are the game's running modules | any SystemJS game |
| `client.js` | Daichi's client, bundled from `runtime/src/link/client.cocos.ts` (62 kB) | Cocos |
| `cocos-server.cjs`, `cocos-page.html`, `cocos-boot.js` | the dev server for Cocos 4 | Cocos |

**Updated:** a stamp file as in `runtime_pkg.rs`. **Removed:** delete `.daichi/local/`; the game never knew.
**Release proof:** `.daichi/` is outside `assets/`, and Cocos only builds `assets/`. A release build searched for `daichi`: nothing [ran].

`pixijs.md` proposes `link/page.ts`, which does the job of `hold.js` and also speeds up timers. If it is built first, use it here instead, bundled as a plain script, and
pass the pause test of section 4. We ran `hold.js` with Cocos, not `page.ts`.

### `hold.js` [ran]

```js
(() => {
  const w = window, raf = w.requestAnimationFrame.bind(w), caf = w.cancelAnimationFrame.bind(w), pnow = performance.now.bind(performance), dnow = Date.now;
  const st = w.setTimeout.bind(w), ct = w.clearTimeout.bind(w), si = w.setInterval.bind(w), ci = w.clearInterval.bind(w);
  let on = false, at = 0, lost = 0, id = 1e9;
  const now = () => (on ? at : pnow()) - lost;
  performance.now = now; Date.now = () => dnow() - (pnow() - now());
  // frames
  let frames = new Map();
  w.requestAnimationFrame = (cb) => { const k = ++id; frames.set(k, { cb, r: on ? 0 : raf((t) => frame(k, t)) }); return k; };
  w.cancelAnimationFrame = (k) => { const f = frames.get(k); if (f) { caf(f.r); frames.delete(k); } };
  const frame = (k, t) => { const f = frames.get(k); if (!f || on) return; frames.delete(k); f.cb(t - lost); };
  // timers: kept by when they are due on the game's clock, so a pause doesn't use up their time
  const timers = new Map();
  const arm = (k, t) => { t.r = st(() => fire(k, t), Math.max(0, t.due - now())); };
  const fire = (k, t) => {
    if (on || !timers.has(k)) return;
    if (t.every !== undefined) { t.due = Math.max(now(), t.due) + t.every; arm(k, t); } else timers.delete(k);
    t.fn.apply(w, t.args);
  };
  const timer = (every) => (fn, ms, ...args) => {
    if (typeof fn !== 'function') return (every ? si : st)(fn, ms);
    const d = Math.max(every ? 1 : 0, Number(ms) || 0), k = ++id, t = { fn, args, due: now() + d, every: every ? d : undefined, r: 0 };
    timers.set(k, t); if (!on) arm(k, t); return k;
  };
  w.setTimeout = timer(false); w.setInterval = timer(true);
  w.clearTimeout = w.clearInterval = (k) => { const t = timers.get(k); if (t) { ct(t.r); timers.delete(k); } else ct(k); };
  // a held game doesn't hear the player: Cocos handles a click at once, so it would press the button
  for (const t of 'pointerdown pointermove pointerup mousedown mousemove mouseup click dblclick touchstart touchmove touchend touchcancel wheel keydown keyup'.split(' '))
    w.addEventListener(t, (e) => { if (on && e.isTrusted) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  // sound and video
  const ctxs = [], C = w.AudioContext;
  if (C) w.AudioContext = class extends C {
    constructor(o) { super(o); ctxs.push(this); if (on) { quiet.c.push(this); super.suspend(); } }
    resume() { if (!on) return super.resume(); if (!quiet.c.includes(this)) quiet.c.push(this); return Promise.resolve(); }
  };
  const media = new Set(), play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (on) { quiet.m.push(this); return Promise.resolve(); } media.add(this); return play.call(this); };
  let quiet = { c: [], m: [] };
  w.__daichiHold = {
    real: { requestAnimationFrame: raf, cancelAnimationFrame: caf, setTimeout: st, clearTimeout: ct, setInterval: si, clearInterval: ci, now: pnow },
    now, contexts: ctxs, get on() { return on; },
    hold() {
      if (on) return; at = pnow(); on = true;
      for (const f of frames.values()) caf(f.r); for (const t of timers.values()) ct(t.r);
      quiet = { c: ctxs.filter((c) => c.state === 'running'), m: [...media].filter((e) => !e.paused) };
      for (const c of quiet.c) void c.suspend(); for (const e of quiet.m) e.pause();
    },
    release() {
      if (!on) return; lost += pnow() - at; on = false;
      for (const c of quiet.c) void c.resume(); for (const e of quiet.m) play.call(e).catch(() => {}); quiet = { c: [], m: [] };
      for (const [k, t] of timers) arm(k, t); for (const [k, f] of frames) f.r = raf((x) => frame(k, x));
    },
    /** One frame while held: the clock moves 1/60 s, timers that come due run, then the frame. */
    step(ms = 1000 / 60) {
      if (!on) return; lost -= ms;
      for (const [k, t] of [...timers].filter(([, t]) => t.due <= now()).sort((a, b) => a[1].due - b[1].due)) {
        if (!timers.has(k)) continue;
        if (t.every !== undefined) t.due += t.every; else timers.delete(k);
        t.fn.apply(w, t.args);
      }
      const f = frames; frames = new Map(); for (const x of f.values()) x.cb(now());
    },
  };
})();
```

Daichi's own client must keep running while the game is held, so it is served with this first line:
`const { setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame, cancelAnimationFrame } = window.__daichiHold.real;`

### The client: the engine, the game's modules, speed, configs [ran]

From `client.cocos.ts`. The rest is the calls `client.three.ts` makes: `forwardProbes`, `registerScenarios`, `registerActions`, `installCheck`, `forwardCapture`. It can't use
`link/shared.ts`, which needs Vite.

```ts
let cc: any;
const engine = async () => {                       // the engine, from the page's own SystemJS
  while (!((window as any).cc?.game && (window as any).System?.import)) await new Promise((r) => setTimeout(r, 15));
  return (window as any).System.import("cc");      // not window.cc: it lacks parts of the public API
};
cc = await engine();
const { game, director, DirectorEvent } = cc;

// One of the game's own running modules (mod.cjs writes calls to this).
(window as any).__daichiGame = async (id: string) => {
  const S = (window as any).System;
  if (id.startsWith("chunks:")) for (let i = 0; !S.has(id) && !S.registerRegistry?.[id]; i++) {
    if (i > 100) throw new Error(`${id.split("/").pop()} is in a bundle the game hasn't loaded yet`);
    await new Promise((r) => setTimeout(r, 100));
  }
  return S.import(id);
};
const ready = new Promise<void>((ok) => {          // Scenarios load only after the first scene
  if (director.getScene()) ok(); else director.once(DirectorEvent.AFTER_SCENE_LAUNCH, () => ok());
});

// Speed: every dt the engine hands out, and enough physics steps to keep up.
let speed = 1, subs: [number, number] | undefined;
const calc = game._calculateDT;
game._calculateDT = function (fixed: boolean) { return (this._deltaTime = calc.call(this, fixed) * speed); };
const setSpeed = (n: number) => {
  const p2 = cc.PhysicsSystem2D?.instance, p3 = cc.PhysicsSystem?.instance, k = Math.max(1, Math.ceil(n));
  subs ??= [p2?.maxSubSteps ?? 1, p3?.maxSubSteps ?? 1];
  if (p2) p2.maxSubSteps = subs[0] * k;
  if (p3) p3.maxSubSteps = subs[1] * k;
  speed = n;
};

// Configs: the object inside the JsonAsset is changed in place. files.content: "/assets/…/hero.tuning.json" → uuid.
const waiting = new Map<string, any>(), live = new Map<string, any>();
const assets = cc.assetManager.assets, add = assets.add.bind(assets);
assets.add = (uuid: string, a: any) => {           // a change made before the game loaded the file
  if (a?.json && waiting.has(uuid)) { patchInPlace(a.json, waiting.get(uuid)); waiting.delete(uuid); }
  return add(uuid, a);
};
const slash = (f: string) => (f.startsWith("/") ? f : "/" + f);
const setFile = (file: string, json: any) => {
  const uuid = files.content[file];
  if (!uuid || json === null) return;
  const a = assets.get(uuid);
  if (a?.json) patchInPlace(a.json, json); else waiting.set(uuid, json);
  live.set(file, json);
};
const current = async (f: string) => live.get(f) ?? assets.get(files.content[f])?.json ?? (await (await fetch("/@daichi/raw" + f)).json());
link?.on("patch", async (m: any) => {
  const f = slash(m.file);
  setFile(f, applyPatch(structuredClone(await current(f)), m.ops));
  link.send({ type: "applied", level: "now", files: [m.file], count: m.ops.length });
});
link?.on("reload", (m: any) => { for (const [f, j] of Object.entries(m.files)) setFile(slash(f), structuredClone(j)); });
```

`window.cc` is there early but lacks parts (`UITransform` was missing [ran]); use what `System.import("cc")` gives.
The `ready` wait is why a Scenario never touches a half-loaded game.

### Where things are, taps, safe areas [ran]

```ts
const { UITransform, Vec3, Camera } = cc, canvas = () => game.canvas as HTMLCanvasElement, v = new Vec3();
const rectOf = (n: any) => {                       // a node's box in canvas pixels, y down
  const cam = director.root.batcher2D.getFirstRenderCamera(n) ?? director.getScene()?.getComponentInChildren(Camera)?.camera;
  if (!cam) return;
  const ui = n.getComponent?.(UITransform), b = n.getComponent?.(cc.MeshRenderer)?.model?.worldBounds, world: any[] = [];
  if (ui) {
    const { width: w, height: h, anchorX: ax, anchorY: ay } = ui;
    for (const x of [-w * ax, w * (1 - ax)]) for (const y of [-h * ay, h * (1 - ay)])
      world.push(Vec3.transformMat4(new Vec3(), new Vec3(x, y, 0), n.worldMatrix));
  } else if (b) {
    const c = b.center, e = b.halfExtents;
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) world.push(new Vec3(c.x + i * e.x, c.y + j * e.y, c.z + k * e.z));
  } else world.push(n.worldPosition);
  cam.update?.(true);
  const at = world.map((p) => { cam.worldToScreen(v, p); return [v.x, canvas().height - v.y] as const; });
  const x = Math.min(...at.map((p) => p[0])), y = Math.min(...at.map((p) => p[1]));
  return { x, y, w: Math.max(...at.map((p) => p[0])) - x, h: Math.max(...at.map((p) => p[1])) - y };
};
const point = (t: any) => {                        // for tap: a node, a component, or a path for cc.find
  const n = typeof t === "string" ? cc.find(t) : (t?.node ?? t), r = n?.worldMatrix && rectOf(n);
  return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};
const send = (e: any) => {                         // the toolkit's input, in page pixels
  if (e.kind === "key") { if (document.activeElement !== canvas()) canvas().focus(); return dispatch(e); }
  if (/rotate\(90deg\)/.test(document.getElementById("GameDiv")?.style.transform ?? "")) {   // the page is turned
    const b = canvas().getBoundingClientRect(), u = (e.x - b.x) / b.width, w = (e.y - b.y) / b.height;
    e = { ...e, x: b.x + (1 - w) * b.width, y: b.y + u * b.height };
  }
  if (!cc.sys.hasFeature(cc.sys.Feature.INPUT_TOUCH)) return dispatch(e);
  const type = { pointerdown: "touchstart", pointermove: "touchmove", pointerup: "touchend" }[e.type as "pointerdown"];
  if (type === "touchmove" && !e.buttons) return;
  const t = new Touch({ identifier: 7, target: canvas(), clientX: e.x, clientY: e.y }), down = type === "touchend" ? [] : [t];
  canvas().dispatchEvent(new TouchEvent(type, { touches: down, targetTouches: down, changedTouches: [t], bubbles: true, cancelable: true }));
};
let safe = mode.safe;                              // top, right, bottom, left, CSS pixels
const setSafe = () => {
  if (!safe) return;
  ["top", "right", "bottom", "left"].forEach((k, i) => document.documentElement.style.setProperty(`--safe-${k}`, `${safe![i]}px`));
  for (const a of director.getScene()?.getComponentsInChildren(cc.SafeArea) ?? []) a.updateArea();
};
setSafe(); director.on(DirectorEvent.AFTER_SCENE_LAUNCH, setSafe);
link?.on("safe", (m: any) => { safe = m.insets; setSafe(); });
```

`rects` messages want CSS pixels from the canvas's corner: multiply by `canvas.clientWidth / canvas.width`.
The list leaves out nodes with `CCObject.Flags.HideInHierarchy` (Cocos's own profiler node).

### `mod.cjs`: Scenarios as modules [ran]

```js
const { stripTypeScriptTypes } = require('node:module'); const path = require('path'), fs = require('fs');
const EXT = ['', '.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.js'];
const RE = /(^|[;\n}])\s*(import|export)\s*((?:[\w$*\s,{}]|\bas\b)*?)\s*(?:\bfrom\s*)?(["'])([^"'\n]+)\4\s*;?/g;
module.exports = (project, file, resolveGame) => {
  const here = path.relative(project, file); let n = 0;
  return stripTypeScriptTypes(fs.readFileSync(file, 'utf8'), { mode: 'transform' }).replace(RE, (all, pre, kind, names, _q, spec) => {
    if (kind === 'export' && !/from/.test(all)) return all;
    let id = spec;
    if (spec.startsWith('.')) {
      const base = path.resolve(path.dirname(file), spec);
      const f = EXT.map((e) => base + e).find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
      if (!f) throw new Error(`${here}: can't find "${spec}"`);
      const rel = path.relative(project, f).split(path.sep).join('/');
      if (rel.startsWith('.daichi/')) return `${pre}\n${kind} ${names}${names ? ' from ' : ''}${JSON.stringify('/@daichi/mod/' + rel)};`;
      id = resolveGame(f);
    } else if (spec !== 'cc' && spec !== 'cc/env') throw new Error(`${here}: can't import "${spec}" here`);
    const v = `__m${n++}`, star = names.match(/\*\s*as\s+([\w$]+)/), list = names.match(/\{([^}]*)\}/);
    const def = names.replace(/\{[^}]*\}|\*\s*as\s+[\w$]+/g, '').replace(/,/g, ' ').trim();
    const parts = (list?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.split(/\s+as\s+/));
    let out = `${pre}\nconst ${v} = await __daichiGame(${JSON.stringify(id)});`;
    if (star) out += ` const ${star[1]} = ${v};`;
    if (def) out += ` const ${def} = ${v}.default;`;
    if (kind === 'export') out += parts.map(([a, b]) => ` export const ${b || a} = ${v}.${a};`).join('');
    else if (parts.length) out += ` const { ${parts.map(([a, b]) => (b ? `${a}: ${b}` : a)).join(', ')} } = ${v};`;
    return out;
  });
};
```

`resolveGame(file)` gives the module id. Dev server: `pathToFileURL(file).href`. In a build, from the script's UUID in `<file>.meta`:

```js
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const cid = (uuid) => {                       // a script's UUID as Cocos writes it in class ids: 5 hex digits, then base 64
  const u = uuid.replace(/-/g, ''); let o = u.slice(0, 5);
  for (let i = 5; i < 32; i += 3) { const n = parseInt(u.slice(i, i + 3), 16); o += B[n >> 6] + B[n & 63]; }
  return o;
};
// each bundle's index.js has System.register("chunks:///_virtual/Hero.js", … _RF.push({}, "bb102TBpLlFwY7hN0YTNz2E", "Hero") …)
// → read all build/web-mobile/assets/*/index*.js, map that id to the module's name; not there: "Hero.ts is not in this build"
```

The regular expression reads `import` and `export … from` at the start of a statement. A dynamic `import("…")` of a game file isn't rewritten; the guide says to use plain imports.

### The proxy

Requests to `/@daichi/*` are answered here. The rest goes on with `Host` and `Origin` set to the game's server and `accept-encoding: identity`. In an answer that is HTML
**and has a `<head>`**: the two tags go in after it, `content-length` is set again, and `content-security-policy`, `x-frame-options` and `etag` are dropped. WebSocket upgrades are piped raw.
No server there: a 502 page saying "Waiting for the game…" that refreshes each second. It listens on 127.0.0.1 only, and answers `raw` and `mod` only for files inside the project.

```js
const inject = (html) => html.replace(/<head(\s[^>]*)?>/i, (m) => m + HEAD); // no <head>: leave it alone
```

### The dev server on the CLI [ran]

It finds the CLI from `cocos` on `PATH`: the real path, then up to the folder that has `dist/scene-runtime/loader.js`. In one Node process it registers its routes, then starts the CLI's own server.

| Route | Answer |
|---|---|
| `/` | the page: `#GameDiv > #Cocos3dGameContainer > canvas#GameCanvas`, the two tags, socket.io, `cocos-boot.js` |
| `/@daichi/settings.json?scene=` | `getCachedPreviewSettings(scene)`. **Its `launch.launchScene` is a UUID and must become the scene's `db://…` address** (`assetManager.queryAssetInfo(uuid).url`), else "Can not load the scene". No scene: 503 |
| `/assets/<bundle>/config.json` | that bundle from the same call's `bundleConfigs` |
| `/assets/<bundle>/index.js` | `System.register("virtual:///prerequisite-imports/<bundle>",[],function(){return{setters:[],execute:function(){}}});` |
| `/assets/<bundle>/import/…`, `native/…` | the file from the asset database's `library` folders. `sendFile` needs `dotfiles: "allow"` |
| `/@daichi/runtime/…` | the CLI's `dist/scene-runtime/` |
| `/@daichi/files.json`, `mod/…`, `raw/….json` | the lists (Scenarios, Actions, tuning file → UUID), a module, a file |
| everything else | the CLI's own preview routes: `...sceneRuntimeResources.get` |

```js
await require(path.join(D, "mcp/start-server")).startServer(PROJECT, Number(PORT)); // the CLI's backend, its tools and the scene worker
const { assetManager } = require(path.join(D, "core/assets"));
const { socketService } = require(path.join(D, "server/socket"));
const { compilationState } = require(path.join(D, "core/scripting/event-emitter"));
let later, was = "", timer, busy = false, again = false;
const tell = (why) => {                          // to every open page: reload, or (scripts broken) keep the old game and say why
  invalidatePreviewSettings(); clearTimeout(later);
  later = setTimeout(() => {
    const st = compilationState.getStatus();
    socketService.io?.emit(st?.state === "failed" ? "daichi:broken" : "daichi:reload", st?.error?.message ?? why);
  }, 100);
};
require(path.join(D, "core/scripting")).default.on("compiled", () => tell("compiled"));
setInterval(() => { const { state } = compilationState.getStatus(); if (state === "failed" && was !== state) tell(state); was = state; }, 300);
for (const e of ["asset-change", "asset-add", "asset-delete"]) assetManager.on(e, (...a) => {
  const what = String(a.map((x) => x?.url || x));
  if (/\.tuning\.json/.test(what)) invalidatePreviewSettings(); else tell(what);   // a tuning file: already live in the page
});
const sync = async () => {                       // the CLI doesn't watch the disk
  if (busy) { again = true; return; }
  busy = true;
  await assetManager.refreshAsset("db://assets").catch((e) => console.error("[daichi] refresh failed", e));
  busy = false; if (again) { again = false; void sync(); }
};
fs.watch(path.join(PROJECT, "assets"), { recursive: true }, (_e, f) => { if (f && !f.endsWith(".meta")) { clearTimeout(timer); timer = setTimeout(sync, 60); } });
await getCachedPreviewSettings().catch((e) => console.log("[daichi] no scene yet:", e.message));   // a project without a scene keeps running
```

`cocos-boot.js`, the page's own start:

```js
const q = new URLSearchParams(location.search);
const base = location.origin;
window.WebEnv = { serverURL: base };
const { loadEngine } = await import('/@daichi/runtime/loader.js');
await loadEngine({ preview: true, backendBaseUrl: base, runtimeResourceBase: base + '/@daichi/runtime/' });
const cc = await System.import('cc');
const { settings } = await (await fetch('/@daichi/settings.json?scene=' + encodeURIComponent(q.get('scene') || ''))).json();
const mods = await (await fetch('/scripting/engine/modules')).json();
settings.assets = { ...settings.assets, server: base, importBase: 'assets/general/import', nativeBase: 'assets/general/native', remoteBundles: [], subpackages: [] };
settings.rendering = { ...settings.rendering, renderMode: 2, customPipeline: mods.includes('custom-pipeline') };
settings.splashScreen = { ...settings.splashScreen, totalTime: 0 };
const G = window.cc || cc;
const B3 = { 'physics-cannon': 'cannon.js', 'physics-ammo': 'bullet', 'physics-builtin': 'builtin', 'physics-physx': 'physx' };
const B2 = { 'physics-2d-box2d': 'box2d', 'physics-2d-box2d-wasm': 'box2d-wasm', 'physics-2d-builtin': 'builtin' };
cc.game.once(cc.Game.EVENT_PRE_SUBSYSTEM_INIT, () => {        // tell the engine which physics it has
  const seed = (s, m) => { for (const k of mods) if (m[k] && s?.backend?.[m[k]]) s.register(m[k], s.backend[m[k]]); };
  seed(G.physics?.selector, B3); seed(G.internal?.physics2d?.selector, B2);
});
await cc.game.init({ debugMode: cc.DebugMode.INFO, overrideSettings: settings });
await cc.game.run();
```

These are the CLI's inner files (`dist/…`), not a promised API. If one is missing, the server stops and says which file, the CLI's version, and the version this was made with (0.2.0-beta.4).

## 6. Scene view

Three places could show a scene. The **running game** is the one that works everywhere, so it comes first.

| Level | Cocos 4 | Creator 3.8 |
|---|---|---|
| 1 list, boxes, picture | the running game's node tree [ran] | the same |
| 2 click, read settings | the running game: 2D by the boxes, last drawn first [think]; 3D by a ray against `model.worldBounds` [ran] | the same |
| 3 change and save | live in the game, then the CLI writes the scene | an extension in Creator, later |
| 4 drag, turn, size | same as 3 | same as 3 |
| 5 one scene alone | the page with `?scene=`, held | same page through Creator [think] |

- **Boxes** go through `link.sendRects`, once a frame at most, only while Scene view or a picker is open, and once after a pause or a step.
- **Settings (level 2):** `fields` per component from the engine's own class info: names from `ctor.__props__`, types and limits from `CCClass.Attr.getClassAttrs(ctor)` (`type`, `min`, `max`,
  `displayName`, `visible`) [doc, 3.8.8 source]. Number, string, boolean, `Vec2`, `Vec3`, `Color`, enums, and asset references shown by name. Position, rotation and scale from the node.

### Who writes the scene file

**The CLI writes `.scene` files. Never edit the JSON by hand from Daichi, and tell agents not to while the project is open.** Edits through its tools change only the lines that need it: 5 of 1,028 in our
test, in 9 to 18 ms [ran].

The CLI keeps **one scene open in memory**. What we saw [ran, 0.2.0-beta.4]:

| You do | What happens |
|---|---|
| Edit the file while the scene is open, then save through the CLI | **your edit is lost, silently** |
| Edit the file, then `scene-reload` | **still the old scene**: it reloads its own memory, not the file |
| Edit the file, then `scene-close` | **your edit is lost**: closing saves first. Opening another scene does the same [doc, its source] |
| `scene-close`, edit the file, `scene-open` | works |
| In our server: `Scene.close({ save: false })`, then `Scene.open({ urlOrUUID })` | works: the file wins |

So: level 3 works like this. The client changes the running node at once, then posts `{ scene, node path, component, property, value }` to `/@daichi/scene`. The server calls
`Scene.open`, sets the property (`scene-set-component-property`, or `scene-update-node` for position), and `Scene.save`. **When the open scene's file changes on disk and the CLI didn't write it** (an agent's own edit, git), the server
closes the scene without saving and opens it again, so the file wins. To know who wrote it, wrap `assetManager.saveAsset` and remember the text it saved: same text on disk means it was the CLI, and nothing is reopened. Without
this, an agent's `scene-save` followed at once by another change would lose that change. [think]; test both. Undo is Daichi's: it puts the old value back the same way.

- Nodes are named by path (`Canvas/Hero`). Two siblings with the same name: that node is read-only, and says why. Ids aren't used, since a prefab's inner nodes don't have their own in the scene file [think].
- A node inside a prefab: the scene stores an override. The CLI handles it; test it before turning on level 3 for those.
- The play page reloads when the scene is saved. In Scene view the client asks for that reload only when nothing is being dragged.

### Creator open beside Daichi (3.8)

Creator owns the file. A later extension (`extensions/daichi/`, installed by the user from a button, removed the same way) would talk to Creator through its message API [doc: `@cocos/creator-types` 3.8.8]:
`Editor.Message.request("scene", "query-dirty")`, `"open-scene"`, `"set-property"`, `"save-scene"`, and `"asset-db"`, `"refresh-asset"` after a file changed on disk.

- Unsaved changes in Creator (`query-dirty` is true): set the property but **don't save**; the user saves in Creator, where they see it.
- Until the extension exists: levels 1 and 2 only, with "Open it in Cocos Creator to change it".
- If an agent edits a `.scene` file while Creator has it open with unsaved changes, one of the two loses. The guide says: ask first.

### What first

Levels 1 and 2 with step 6; level 3 for Cocos 4 with step 8. Level 5 after that. The Creator extension only when someone uses 3.8 with Daichi.

## 7. Everything an agent and a user can do

1. **Empty folder.** The guide has `cocos create -t 2d -j <dir>` (0.6 s). It makes no `assets/`, no `tsconfig.json` and no `.gitignore` [ran]; the guide gives both files. No CLI: the guide's install steps; Play says "Cocos CLI isn't installed".
2. **Existing game.** 3.x: Daichi sets `client.link` to Creator's preview and says to open Creator. It **never** runs the CLI on it. 4: as a new game.
3. **Languages and set-ups.** TypeScript and JavaScript components. npm packages in a Cocos game work in the game, not in Scenarios.
4. **Creator open at the same time.** Section 6. Two CLI servers on one project can both start (no lock) and overwrite each other [doc]; Daichi runs one, and agents use its `/mcp` instead of starting another.
5. **Missing or other version.** Daichi shows the version from `package.json` and the CLI's. It doesn't upgrade a project by itself.
6. **First open.** 26 s for a 2D project [ran], minutes for a big one. The console shows the import lines.
7. **Code edit.** Page back in 0.6 to 0.85 s, Scenario back in 1.0 to 1.4 s [ran]. The CLI does **not** watch the disk [ran]; our server watches `assets/` and asks for a refresh 60 ms after the last write. Creator refreshes by its own rules [think].
8. **Doesn't compile:** the old game stays, the error shows, it reloads when fixed [ran]. **Crash at boot:** error with stack [ran]. **Endless loop:** the page hangs, Stop or reload works, as in any web game.
9. **Scene or asset changed:** the game reloads. An open scene in the CLI: section 6.
10. **Several agents:** files as usual. For scenes, all through the one server. Two agents in one scene: the CLI opens one scene at a time, so opening another closes and **saves** the first. The guide says so.
11. **Agent looks itself:** own browser on the port; `/mcp`.
12. **Renamed or deleted Scenario:** the page's list is read at load; Daichi's list from disk. A missing id fails with "still waiting", as today. Deleting a script also deletes its `.meta` [ran].
13. **Slow load:** the Scenario waits for the first scene.
14. **Engine object late or twice:** there is one `cc.game` per page. The client waits for it.
15. **Another pick:** `Superseded` stops the older one, as today.
16. **Throws, hangs, no such id:** as today: a reload, then the console error.
17. **State from a save or random roll:** a Scenario sets `sys.localStorage` before `loadScene`, or the component's fields. Seeded with `setRandGenerator`.
18. **Pause during anything:** section 4. During loading: nothing shows until Play.
19. **Own pause or time scale:** `game.pause()`, `director.pause()`, `setTimeScale` keep working under Daichi's hold and speed.
20. **Config read every frame:** live. At boot: `apply: "restart"`. In a list: in place. 60 changes a second: each is one small object change.
21. **User drags while the agent edits:** as today; Daichi's drafts decide.
22. **Slow action:** awaited up to 30 s. An action that loads a scene: return the promise.
23. **Several screens, turned, safe areas, density:** section 4 [ran for each].
24. **Touch, keys, text fields** [ran]. Gamepad, pointer lock: as in any page. Sound waits for a click in a normal browser, as today.
25. **Hidden view:** no frames; goes on [ran].
26. **Daichi restarts:** `Link` reconnects; needs the new `hello` (section 13). Game restarts: page reload.
27. **Picture, clip, strip** [ran].
28. **Old and new** [ran the replay twice, same numbers].
29. **Server, login:** more `run` entries. The proxy's own socket is only for the page.
30. **Release build:** section 8. Proof: the build searched for `daichi` [ran], and the gate looks in `build/`.
31. **Daichi removed:** delete `.daichi/`. The game builds with `cocos build` or in Creator, as before.

**Only here:**

32. `.meta` files: Creator, the CLI and our server make them by themselves for new files in `assets/` [ran]. An agent writing one itself must use a new random UUID: a copied `.meta` gives two files one UUID, and scenes break.
33. Renaming a script outside Creator or the CLI: move its `.meta` with it, or every scene that uses it loses the component.
34. `cocos build` while the dev server runs with a script that doesn't compile: **it ends with exit 0** [ran], and the build has the last version that compiled. With the server stopped it failed with exit 34 [ran]. So `tsc` always runs first (section 8).

## 8. The other tabs

- **Animation, characters:** Daichi's rig players are for Phaser and Three.js. Cocos has its own Spine and DragonBones players, `Animation` clips (`.anim`) and Marionette. First: agents use those, and a Scenario shows each move. A player
  for Daichi's rigs in Cocos would be a component drawing a mesh; later, if asked.
- **Feel, UI, Actors, Screens:** made as prefabs and scenes in Cocos. The content loader has no Cocos version, and shouldn't be the first job.
- **Sound:** `AudioSource`. `happened("sound:<name>")` by clip name.
- **Assets:** in `assets/`. The index should skip `library/`, `temp/`, `local/`, `profiles/`; it reads `.gitignore`, so the guide's `.gitignore` solves it (the CLI writes none; Creator does). Don't add those names to `SKIP_DIRS` (`crates/index/src/scan.rs`):
  a Phaser game may have a `src/local/`.
- **Code:** as today. The project's `tsconfig.json` from the guide gives right types: `temp/tsconfig.cocos.json` from the CLI has `moduleResolution: "node"`, which TypeScript 7 refuses [ran]; the guide's sets `bundler`.
- **Gate:** `["npx tsc --noEmit -p tsconfig.json", "cocos build -j . -p web-mobile"]`. The first needs `typescript` in the project's dev dependencies. It caught a script the build let through [ran].
- **Build and release:** a `cocos` builder. Cocos 4: `cocos build -j . -p web-mobile`, output `build/web-mobile`; 2 minutes the first time, 6 s warm, 29 MB for our small game with everything on [ran]. Creator 3.8:
  `CocosCreator --project <dir> --build "platform=web-mobile"`; **exit 36 is success** [doc], so the step must read it so. Android and iOS: Daichi's own wrapper around the web build (`platform/capacitor.rs`) comes
  first [think]; Cocos's native build (`-p android`, `-p ios`) needs its SDKs and is a later choice. WeChat and other mini-games: built in Creator, not in Daichi.
- **Studio, Retention, Releases, Study, Testing:** nothing engine-specific. `daichi show move:` and `board:` don't apply.

## 9. What the agent is told

The `daichi-engine` skill for Cocos.

````md
---
name: daichi-engine
description: Load before building or running this Cocos game. How the project is laid out, how to run it, how to make scenes, and what Daichi's parts mean here.
---

# Cocos in Daichi

This game is a Cocos project. `package.json` `creator.version` says which: `4…` is Cocos 4 (made with the `cocos` command),
`3.8…` is Cocos Creator (the user's editor). Don't open a 3.x project with `cocos`: it rewrites every file in place.

## Layout

- `assets/`: everything in the game. Scenes (`.scene`), prefabs, scripts (`.ts`), pictures, sounds. Only this is built.
- Every file has a `.meta` beside it with its id. Never copy a `.meta`, never delete one alone, and move it with its file. Commit them.
- `assets/resources/`: loaded by path at run time (`resources.load("tuning/hero.tuning", JsonAsset, …)`). Put tuning files in `assets/resources/tuning/`.
- `library/`, `temp/`, `local/`, `profiles/`, `build/`: made by Cocos. Don't read or commit them.
- `.daichi/scenarios/`, `.daichi/actions/`: outside `assets/`, so never in a release.

New project: `cocos create -t 2d -j <folder>` (or `-t 3d`), then add:
`.gitignore` with `library/ temp/ local/ profiles/ build/ node_modules/`, and `tsconfig.json`:
`{ "extends": "./temp/tsconfig.cocos.json", "compilerOptions": { "moduleResolution": "bundler", "skipLibCheck": true, "lib": ["ES2022", "DOM"] }, "include": ["assets/**/*"] }`
The `temp/` file appears after the first start. The `cocos` command comes from github.com/cocos/cocos-cli; `cocos-cli` on npm is something else.

## Run

- `.daichi/project.json`: `"run": { "client": { "cmd": "cocos start-mcp-server -j .", "port": 7460 } }`. Daichi runs it and serves the game on that port.
- Creator 3.8: `"client": { "cmd": "", "port": 7461, "link": "http://localhost:7456" }`. The user must have Creator open; its real port is at the top of its window.
- Gate: `["npx tsc --noEmit -p tsconfig.json", "cocos build -j . -p web-mobile"]`. Keep `tsc` first: a build can succeed with old code when a script doesn't compile.
- Look at the game yourself at `http://localhost:<port>/?daichi=game`; a Scenario at `&scenario=<id>`. Chrome needs `--use-angle=vulkan --ignore-gpu-blocklist` for WebGL.

## Scenes and prefabs

- Change scenes with Cocos's tools (at `/mcp` on the same port: `scene-open`, `scene-create-node-by-type`, `scene-add-component`, `scene-set-component-property`, `scene-update-node`, `scene-save`). They keep the ids right.
- Only one scene is open at a time. Opening another **saves** the first.
- **Don't edit a `.scene` file by hand while it is open there: the next save overwrites your edit, and `scene-reload` doesn't read the file.** If you must: `scene-close`, edit, `scene-open`.
- With Creator open, ask the user to save before you change a scene they have open.
- Start a script on a node with `scene-add-component` and the class name in `@ccclass("Hero")`.

## Numbers

```ts
// assets/scripts/Tuning.ts: the game's own; one live object per file
import { JsonAsset, resources } from "cc";
export const tuning: Record<string, any> = {};
export const loadTuning = (id: string) => new Promise<any>((ok, no) =>
  resources.load(`tuning/${id}.tuning`, JsonAsset, (err, a) => (err ? no(err) : ok((tuning[id] = a!.json)))));
```

Read the value when you use it (`tuning.hero.values.speed` in `update`), not once in `start`, so the user's changes show at once.
A value you must copy: put `"apply": "restart"` on the knob. Keep `a.json` itself; a copy won't change.

## Scenarios

```ts
import { director } from "cc";
import { tuning } from "../../../assets/scripts/Tuning"; // the game's own running copy
export const name = "Hero nearly dead";
export const inputs = { hp: { type: "number", default: 10 } };
export async function run(cc: any, daichi: any, { hp }: { hp: number }) {
  await new Promise((ok) => director.loadScene("Main", ok));
  await daichi.until(() => tuning.hero, "the tuning file");
  cc.find("Canvas/Hero").getComponent("Hero").hp = hp;
}
```

- `run(cc, daichi, inputs)`, an Action `run(cc, inputs, daichi)`. `cc` is the engine.
- Import only `cc`, files of the game, and files in `.daichi/`. Plain `import` lines, not `import()`.
- `daichi.tap("Canvas/PlayButton")` taps a node; `daichi.press("Space")` a key; `daichi.happened("sound:coin")` waits for a clip.
- `quickJump = true` only if the Scenario works in a running game: persistent nodes (`addPersistRootNode`) stay.
- Watches: `globalThis.daichi?.watch("speed", () => this.speed, { unit: "px/s" })` in the component's `start`.

## Traps

- `setTimeout` keeps its timing when the game is paused with `game.pause()`; use `this.schedule` for the game's own waits.
- `AudioSource.playOneShot` isn't stopped by `game.pause()`; keep long sounds on `play()`.
- Fast physics needs `PhysicsSystem2D.instance.maxSubSteps`; Daichi raises it when the user speeds the game up.
- On Linux the CLI can't import FBX models or HDR skies. Use pictures, or shapes made in code, or import them on Windows or Mac.
- A new file in `assets/` shows up in about a tenth of a second and reloads the page. A tuning file doesn't reload it.
- Cocos runs `start()` on the first frame, not when the node is added; a Scenario waits for what it needs.
````

## 10. Changes in Daichi, file by file

| File | Change | Why Phaser can't be affected |
|---|---|---|
| `crates/project/src/config.rs` | `Engine::Cocos`, label "Cocos". `RunCommand.link: Option<String>` (serde default, skipped when none), `cmd` gets `#[serde(default)]` | a new value and an optional field |
| `crates/project/src/init.rs` | `detect_engine`: after `phaser` and `three`, a `creator.version` in `package.json` | checked last |
| `schemas/project.schema.json`, `runtime/schemas/project.schema.json` (`npm run sync:schemas -w @daichi/runtime`), `apps/web/src/generated/` (`npm run gen:types`) | the new value and field | additions |
| `crates/cli/src/main.rs` (`init`), `apps/web/src/app/Welcome.tsx` (`engineLabel`) | the name | new arms |
| `runtime/src/link/hold.ts`, `runtime/src/link/client.cocos.ts` | new, section 5 | not imported by anything Phaser loads |
| `runtime/scripts/build-lint.ts` | two more bundles: `client.cocos.ts` (es, for browsers) and `hold.ts` (iife, first in the page) → `crates/engine/src/weblink/` | separate outputs |
| `crates/engine/src/weblink/` (`web-link.cjs`, `mod.cjs`, `cocos-server.cjs`, `cocos-page.html`, `cocos-boot.js`) | new, hand-written, in with `include_str!` | new |
| `crates/engine/src/weblink.rs` | `ensure(project)`: writes the folder and its stamp. `command(project, run) -> Option<DevCommand>`: `run.link` → `node …/web-link.cjs --project . --to <link>`; a command starting `cocos start-mcp-server` → `node …/cocos-server.cjs --project .` | gives `None` for every Phaser and Three run |
| `crates/core/src/daemon/procs.rs` (`start_proc`) | `linked` gets `.or_else(\|\| weblink::command(&game, &run))` after `linked_command`. `on_port` then adds `--port N --strictPort`, which the scripts read | runs only when the Vite link gave `None` **and** the run is one of ours |
| `crates/engine/src/configs.rs` (`file_of`) | Cocos: `/assets/resources/tuning/<id>.tuning.json` | only for the engine Cocos |
| `crates/engine/src/checks/gate.rs` (`out_dir`) | Cocos: `build` | same |
| `crates/build/src/builder/cocos.rs`, one line in `builder.rs` `all()`, **before** `WebBuilder` (which takes any `package.json`) | the builder of section 8 | `detect` needs `creator.version` |
| `sections/engines/cocos.md`, `crates/engine/src/skills.rs` (`all`) | the skill of section 9, only in Cocos projects | other games get the same list |
| `sections/daichi-skill.md`, `test-skill.md`, `content-skill.md` | one line: other engines, see `daichi-engine` | text |
| `runtime/src/core/link.ts` | `hello` type gets `can?: string[]`; `Link` gets an optional `onReopen` | Phaser and Three don't pass them |

## 11. Steps

Each one is useful alone. After each: `npm run lint && npm run typecheck && npm test`, open the demo Phaser game once.

1. **A built Cocos game plays in Daichi.** `hold.ts`, `client.cocos.ts` with `hello`, console, `perf`, pause, step, speed; `web-link.cjs` for a folder; `run.link`; `weblink.rs`; the line in `procs.rs`.
   See: a `web-mobile` build with `"link": "build/web-mobile"` plays; Pause stops it; Step moves one frame. This already covers any web game that builds to a folder.
2. **Cocos 4 live.** `cocos-server.cjs`, the page and the boot file. See: change a number in `Hero.ts`, the game is back in about a second; break the script, the old game stays and the console says why.
3. **Scenarios, Actions, Events, toolkit, pictures.** `mod.cjs`, the lists, `tap`, `press`, `settled`, `happened`, safe areas. See: a Scenario that imports the game's module, taps a button and waits for a sound, on the dev server and on a build.
4. **Configs, the skill, the gate, the builder.** See: drag a speed, the hero speeds up without a reload; `daichi` creates and builds a new game from the skill alone.
5. **Creator 3.8 through the proxy**, on a Windows or Mac PC with Creator. Check: the port, the page's toolbar hidden, `[...System.entries()]` for the module ids, how long a code change takes, whether saving a tuning file reloads.
6. **Scene view levels 1 and 2** (list, boxes, pick, settings). Both versions.
7. **Side by side and frame by frame**: `take`, `replay`, `seedEngine`; run `daichi show`.
8. **Scene view level 3** for Cocos 4: `/@daichi/scene`, and reopening the scene when its file changes on disk. See: change a position, the file has it, the hand edit of another line survives.
9. **Later:** level 5, the Creator extension, a Daichi rig player.

## 12. Risks and open questions

- **The biggest: the dev server uses the CLI's inner files** (`dist/server/middleware`, `dist/core/scene/runtime/resources`, `dist/mcp/start-server`…), which can change with any beta. Its `cocos preview` command existed and was removed before; if it comes back, use it with the proxy
  and drop our server. Keep all inner names in one file, and pin the CLI version we tested.
- **Creator 3.8 was not tried.** The client runs on the same engine code, but the page around it is Creator's. Step 5 decides whether the proxy is enough.
- The engine's own names we touch (`game._calculateDT`, `ActionManager._arrayTargets`, `batcher2D.getFirstRenderCamera`) aren't public. They exist in 3.8.8 and 4.0.0-beta.4. A game built with 3.8.6+'s "Mangle Engine Internal Properties" may
  have them renamed [think]; then speed, `settled`, taps on nodes and boxes would fail while the rest works. Test on such a build; the dev server doesn't mangle.
- Not tried: 3D physics speed, Spine and DragonBones, Marionette, bundles loaded late, `remoteBundles`, Windows and Mac paths in the CLI route, a project with several hundred assets, real phones.
- Would anyone want PinK or Creator's own window inside Daichi? Not planned.
- The CLI takes 2.2 GB on disk with its engine. Should Daichi install it, or only say how? The plan only says how.
- `CLAUDE.md` still says "Never build with … Cocos". The owner changes that line, not an agent.

## 13. What I need from the shared part

1. **`run.<name>.link`**: an address or a folder; Daichi runs `web-link.cjs` on that entry's `port` in front of it, and `cmd` may be empty. This is the answer for **every web game without Vite** (webpack, Parcel, PlayCanvas's own server, engine web
   exports), so it belongs to the shared part, not to Cocos. Whoever builds first writes it.
2. **One hold script for all web engines**: `hold.js` here or `page.ts` in `pixijs.md`. One of them, not both.
3. **`Link.onReopen`** so the client can say `hello` again after Daichi restarts. Also asked for in `pixijs.md`.
4. **`watch_port`** (`crates/core/src/daemon/procs.rs`) gives up after 180 s. An engine that imports on first start can take longer. Let it look as long as the process runs.
5. `can` for Cocos: `pause`, `step`, `speed`, `scenario`, `action`, `config`, `watch`, `capture`, `record`, `replay`, `safe`, `mute`, `tree`, `rects`, then `pick`, `props`, later `set`, `move`, `open`.

Corrections to the README:

- "Pictures and clips" lists `rec-config`, `rec-clip`, `rec-end`, `rec-stop` for `record`. Those belong to the recorder with `settings` (`runtime/src/core/recorder.ts`). A plain `record` answers `record-piece` and `record-end`
  (`runtime/src/core/capture.ts:206`, `:211`) [ran].
- "It reconnects… and queues": true, but it does **not** send `hello` again (`runtime/src/core/link.ts`, `Link`), so after a Daichi restart the tree, status and Scenarios stay empty until a reload [ran].
- "It does not stop `setTimeout`/`setInterval`" (Three): also, a click while paused still reaches a game that handles clicks at once; Cocos does [ran].
- `gate.rs` looks for Daichi's marker only in Vite's `outDir` or `dist` (`crates/engine/src/checks/gate.rs:199`), so any engine that builds elsewhere passes without being looked at.
