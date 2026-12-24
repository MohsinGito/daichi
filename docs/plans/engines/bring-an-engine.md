<!-- Draft of the skill `daichi-bring-engine` (phase 2 of phases.md). Two agents that knew nothing of Daichi used an earlier
draft on 23 December 2026: one joined a Babylon.js game, one a Godot game. What they stumbled over is fixed here; this exact text
has not been tried again, and neither has the split into `.daichi/engine/` and `.daichi/game/`. `daichi-link` and `.daichi/kit/` are the trial's names; when built they are `daichi link` and part of Daichi. -->

---
name: daichi-bring-engine
description: Load when this game uses an engine Daichi doesn't know, when the user wants to use "another engine", or to add to or fix the game's engine folder (`.daichi/engine/`). Says how Daichi works from an engine's side and how to join any engine to it, step by step.
---

# Bring your own engine

Daichi knows no engine by itself. What it knows about this game's engine is in one folder, `.daichi/engine/`: the **engine
pack**. You write it, no Daichi update is needed, and you can improve it any time. What is only about this one game goes beside it, in
`.daichi/game/`, so the pack can serve the user's next game too.

The user picked the engine because they like it. Keep building the game the way that engine's people build games. The pack
only lets Daichi start the game, talk to it, and tell the next agent how things are done here.

You don't have to do all of it. **One real situation of the game that plays from Daichi is already worth having.**
Each part after that switches on one more thing for the user. A part that can't work is left out and said plainly.

## 1. One rule: a game is a page

**Daichi shows every game as a page on a port, and that page talks to Daichi through Daichi's kit.**

- A web engine is a page already. You add a small file that tells the kit where things are.
- An engine that isn't web gets a page too: its own web export if it is good, else a small page your pack serves that shows
  the running game's picture and hands keys and clicks back.

Loading the page means **a fresh start of the game**. Daichi opens it with things in its address: the link, and maybe
`scenario=<id>` and `inputs={…}`. The kit reads them. Opened by hand, without the link, the kit does nothing.

You never send Daichi's messages yourself. The kit does: it joins, joins again when Daichi restarts, holds the page's time for
pause, takes pictures and clips, and reports the console, crashes and speed.

## 2. What the user does with it

| Where | What the user does there | What it needs from the pack |
|---|---|---|
| Play, the game | plays; pause, one step, slow motion | the page; time that can be held |
| Play › Scenarios | jumps to a situation ("boss fight, full health") | Scenarios that run |
| Play › Configs | drags a slider and feels the change at once | numbers in `<id>.tuning.json`, read where they're used |
| Play › Actions | presses "Give 1000 coins" | Actions that run |
| Play › Console | sees errors, frames per second, live values | mostly free with the kit |
| Play › Scene | sees the list of what's on screen, clicks a thing | `tree`, `rects`, `pick`, `props` |
| Studio | pictures and clips of the game | a canvas, or `picture` |
| Audio, Art, UI, Animation | makes and picks files | your guide: where such files go, how this engine loads them |
| Build | a release to give to players | a command, and the folder it fills |

Daichi's words, which you will translate for this engine in the guide:

- **Scenario**: the real game, started at one moment. Afterwards the player has the controls. Never a fake picture of it.
- **Action**: a button that changes the running game.
- **Config**: numbers a person would want to try at other values, in `<id>.tuning.json`, each with words.
- **Moment**: the punch of something happening: shake, flash, particles.
- **Scene, Actor, Screen, Kit**: a place; a thing placed in it; a menu or HUD; the shared colours and text styles. Use the
  engine's own files for these when it has them.

## 3. The folder

```
.daichi/engine/
  engine.json     plain facts
  link.ts         a web engine on Vite: fills the kit's hooks (`link.js` works too)
  vite.mjs        optional: Vite plugins of your own (default export: a list), for an engine that keeps its running game to itself
  …               any other engine: whatever serves the page, and the engine's side of it
  characters.ts   optional, a web engine: draws Daichi's 2D characters (section 6)
  guide.md        how to build with this engine, in any game

.daichi/game/     this game's side
  link.ts         hands the running game to the pack; the live values
  guide.md        this game: its files, its Scenarios, what goes wrong here
```

**Nothing about this game in `.daichi/engine/`**: no name of its files, scenes, enemies or numbers. Ask of each line: would it be right in another game made
with this engine? If not, it goes in `.daichi/game/`. Daichi loads `.daichi/game/link.*` when it is there, else `.daichi/engine/link.*`. Swapping the pack never touches
`.daichi/game/`.

**Is there a pack already?** (`daichi engine` says so.) Then don't write one: write this game's side, and add to the pack only what it can't do yet.

`engine.json`. Only `id` and `label` are needed; leave out what you don't know. Without `can`, Daichi only plays the game: name each part there when you
have seen it work.

```json
{
  "id": "excalibur", "label": "Excalibur", "dimensions": ["2d"],
  "packages": ["excalibur"], "files": [],
  "code": ["ts", "js"], "skip": [],
  "unit": "px",
  "build": { "cmd": "npm run build", "out": "dist" },
  "copies": 2,
  "can": ["pause", "step", "speed", "scenario", "action", "config", "capture"]
}
```

| Field | Means |
|---|---|
| `dimensions` | `2d`, `3d` or both |
| `packages`, `files` | what says "this is that engine": a `package.json` dependency, a file at the root |
| `code` | file endings that are game code |
| `skip` | folders the engine fills by itself (caches, imports, builds). Get this right: a missed cache folder sends Daichi thousands of changes |
| `unit` | what positions are counted in: `px`, `m`, `units` |
| `copies` | how many copies can run at once. `1` when one engine process serves the page |
| `build` | the command that makes a release, and the folder it fills. With it, Daichi's Build can make one |
| `madeWith` | the engine version you made this with |
| `can` | what works **today**. Daichi shows only those buttons: `pause`, `step`, `speed`, `scenario`, `action`, `config`, `watch`, `capture`, `record`, `tree`, `pick`, `props`, `characters` |

How the game starts is in `.daichi/project.json`, `run.client`: `cmd` and `port`. The command runs from the game's folder and
gets the port in `PORT`. "Ready" means the port answers. **Pick a port nothing uses** (`daichi run list` says when one is taken):
when another program holds it, Daichi moves the game to the next free one if the command reads `PORT`.

- **Vite**: the kit's config wraps the game's own, which stays as it is:
  `"cmd": "npx vite --config .daichi/kit/vite.config.mjs"`, same port as before. It loads your link into the page, only while
  Daichi runs it.
- **Anything else**: a command of your pack (say `node .daichi/engine/serve.mjs`) that serves the page on `PORT`, with
  `.daichi/kit/kit.js` as the **first** script in `<head>`, then your own script that calls `daichiKit.join`. Files you build or export for
  this go in `.daichi/local/…` (never in git, never in the game's own folders).

`.daichi/kit/` and `.daichi/local/` are Daichi's: read them if you like, don't change them. Leave `"engine"` in `project.json` as it is.
Start the game through Daichi, not by hand; parts of the kit are put in place at that start.

## 4. The kit

```ts
import { join } from "@daichi/kit";        // on Vite. In any other page: const { join } = window.daichiKit

const daichi = join({ id: "excalibur", version: "1.0.1" });   // at page load, before the game is ready
// when the engine object exists (again, if the game makes a new one):
daichi.ready({ canvas: () => engine.canvas /* … */ });

daichi.watch({ speed: () => hero.speed });        // live values the user can see; said once, Daichi reads them
daichi.log("warn", "no sound: hit");              // console.* and crashes in the page are sent already
daichi.error("attempt to index nil", "boss.lua:41");
```

A whole link for a game made of modules, in its two halves. The game exports one object it could use itself; it is imported after `join`:

```ts
// .daichi/engine/link.ts: any game made with this engine
import { join } from "@daichi/kit";
export function connect(load, watch) {
  const daichi = join({ id: "babylon", version: "9.40" });   // first, so an error at the start is seen too
  load().then((game) => {
    daichi.ready({ game, canvas: () => game.engine.getRenderingCanvas(), busy: () => !game.scene?.isReady() });
    if (watch) daichi.watch(watch(game));
  });
}
```
```ts
// .daichi/game/link.ts: this game
import { connect } from "../engine/link";
connect(() => import("../../src/main").then((m) => m.game), (game) => ({ gems: () => game.gemsLeft }));
```

An engine that isn't on Vite does the same in its own way: the pack's program looks in `.daichi/game/` for the game's live values.

**All hooks, with what each gives, are in `hooks.ts` of the kit (`.daichi/local/kit/kit/hooks.ts`): read that file, it is the contract.** Every one is optional; a missing
one means "can't". In the order they are worth having:

| Hook | For | |
|---|---|---|
| `canvas()` | pictures, clips | the canvas the player sees. No canvas in the page: `picture()`, a PNG data URL |
| `game` | Scenarios and Actions in JavaScript | what their `run(game, …)` gets: the engine object and what the game offers |
| `busy()` | `daichi.settled()` in Scenarios | true while something is on its way: a tween with an end, a fade, a load. Not for a loop that never ends |
| `tree()` | the list | `[{ id, name, type?, parent?, visible?, source? }]`, a parent before its children |
| `rects(only?)` | outlines | `{ [id]: { x, y, w, h } }`: of `only` these, or of all that are drawn |
| `pick(x, y)` | clicking a thing | its id |
| `props(id)`, `set(id, key, value)` | its values, and changing one in the running game | `[{ key: "x", value: 5 }, …]`, in the order to show them |
| `point(thing)` | `daichi.tap(thing)` | its middle |
| `draw()` | an edit or a picture while the game stands still | draws the same moment again. Without it the kit lets one frame run in which no time passes: enough for most engines |
| `asset(file)` | a picture or sound that changed on disk | shows the new one. Without it the page loads again |
| `seed(n)`, `scene()`, `numbers()` | the same random numbers each time; the scene's name; draw calls and cameras | |
| `editor(host)` | handles and dragging in Scene view | the last thing to write, if at all: without it things are still selected and changed by their values |
| `pause(on)`, `step()`, `speed(x)` | an engine whose time isn't the page's | leave them out otherwise: the kit holds the page's own time, for frames, timers, clocks, CSS and sound |
| `scenarios()`, `scenario(id, inputs)`, `action(id, inputs)` | Scenarios and Actions not written in JavaScript | throw to say it failed, in words: the user reads them |
| `config(id, values)` | numbers the page can't share | `values` of `<id>.tuning.json`: each file once after `ready`, then after every change |

Places are in the page's pixels, from the canvas's top left corner. Every hook may answer with a promise, except `canvas`, `draw`, `point`, `scene`, `numbers` and `seed`.

What arrives while the game still loads waits until you call `ready`. When the game makes a new one of itself, call `ready` again: the newest counts.

Ask the engine for its state each time a hook is called. Don't keep copies, and don't lean on its events: several engines drop all
listeners when a scene changes. The kit finds out what changed.

## 5. Scenarios, Actions, Configs

**Scenarios and Actions**, when the game's code runs in the page: files in Daichi's folder, never in the game's code.

```ts
// .daichi/scenarios/gameplay/boss.scenario.ts      groups: screens, gameplay, vfx
export const name = "Boss fight, full health";
export const quickJump = true;                       // may start in the running game, without a fresh page
export const inputs = { hp: { type: "number", label: "Health", default: 100 } };
export async function run(game, daichi, inputs) {    // `game` is your `game` hook
  await game.startLevel("boss", { hp: inputs.hp });  // through the game's own code
  await daichi.until(() => game.boss?.awake, "the boss to wake");
}
```
```ts
// .daichi/actions/player/give-coins.action.ts
export const name = "Give coins";
export const inputs = { amount: { type: "number", label: "How many", default: 100 } };
export function run(game, inputs) { game.player.coins += inputs.amount; return `Coins: ${game.player.coins}`; }
```

The toolkit in `daichi`: `until(check, "what")`, `frames(n)`, `settled()`, `tap(x, y)` or `tap(thing)`, `press("Space")`,
`step("start", "words")`. A wait gives up after 30 s and says what it waited for; a Scenario that isn't there after 40 s has failed.

**In any other language** Daichi still lists them from those files, so keep a small one with `name`, `inputs` and an empty `run() {}`,
and do the work in the engine's own language, reached from your `scenario` and `action` hooks by the same id (`boss`).

If the game gives no way in (everything is hidden inside a closure), add one small thing to the game: a function or object it
could use itself, such as `startLevel(id, state)`. Not a Daichi word in it.

**Configs**: a file `<id>.tuning.json` beside the game's code.

```json
{ "values": { "run": { "speed": 240 }, "jump": { "height": 120 } },
  "knobs": { "run.speed": { "name": "Run speed", "says": "How fast the hero runs", "min": 50, "max": 600, "unit": "px/s" } } }
```

On Vite, `import { values } from "./player.tuning.json"` is enough: the kit changes that same object while the game runs (and the words
of the sliders stay out of the players' game). The game must read the number where it's used (`values.run.speed`), not copy it at the
start. A number that only counts when a level starts says so in its `says`.

`daichi check` tells whether a tuning file reads well. Daichi tidies the file when a slider moves, and `save` keeps the user's try: don't
commit numbers you only tried.

## 6. The order to work in

Try each before the next. Stop where it stops being worth it, and say where you stopped.

1. **Start the game from Daichi's command.** `engine.json`, `run.client`, `skip`. Does it start and stay up?
2. **Join.** `join`, `ready({ canvas })`. The console, crashes, speed and pictures come with it.
3. **One real Scenario**: a moment deep in the game, not the title screen. **This is the first thing to show the user.**
4. **Pause, step, speed.** Pause must stop everything: movement, timers, sound, effects, menus. Look, don't assume (section 8).
5. **Configs**: one tuning file with three or four real numbers.
6. **Actions**: two that help to test this game.
7. **Live values**, then the list: `tree`, `rects`, `pick`, `props`.
8. **The guide** (section 9). Then a release build, and look inside it (section 11).

**Characters**, when this game wants one made in Daichi. A 3D model (`.glb`) or a sprite sheet needs nothing: load it the engine's way and say how in the guide. A 2D character
with bones comes as `<id>.rig.json`:

- **A web engine**: `daichi content add` puts Daichi's player in the game. It has no engine in it: `live.update(dt)` each frame gives a list of pieces, in order, with
  points, picture positions, triangles, colour and blend. `characters.ts` in the pack draws them, so the engine must draw a textured mesh whose points change every
  frame. Up is up (y grows upwards) and the feet are at 0,0. Offer `load`, `add`, `play`, `queue`, `wear`, and pass on the beats.
- **Any other engine**: `daichi anim export <id>` gives a sheet and a file with its moves. Turn that into the engine's own kind of animation.
- Look at the same pose here and in Daichi, side by side, before you put `characters` in `can`.

## 7. How to find out how the engine does each thing

- Which version does **this game** use? Read that version's docs and source, not the newest. Web engines sit in
  `node_modules` with their source; most others publish theirs.
- For each part, answer one question: *where does the engine keep this?* Where does a frame start? Where does its time come
  from? What holds the current scene? What plays sound?
- **Write a small probe and look** before the real thing. "The docs say it pauses" is not the same as three pictures, a second
  apart, that are the same.
- Does the engine have a debug or remote protocol, plugins, a "run without a window" mode? Use those before private parts. If
  you must touch a private name, keep them all in one place that does nothing when the name is gone.
- An engine that isn't web needs a way between your page and the running game. Smallest first: its own web export; its own
  remote protocol; a small WebSocket or HTTP server in your pack that the game joins.

## 8. See it work

- `daichi run restart client`, `daichi run logs client`: does the command start, and what does it print?
- `daichi-link open`, `daichi-link open --scenario boss`: opens your own hidden copy of the game, joined, as the app would.
  Then `shot now.png`, `click 200 300`, `key ArrowRight`, `close`.
- `daichi-link`: what the running copy has said, part by part, and when.
- `daichi-link send '{"type":"pause"}'`: one message, and what came back. Others: `play`, `step`, `{"type":"timescale","scale":0.25}`,
  `{"type":"scenario","id":"boss"}`, `{"type":"action","id":"give-coins","inputs":{}}`, `{"type":"capture","name":"a"}`.
- `daichi-link set player.run.speed 400`, then `reset` or `save`: as the slider.
- "The running game took it" means your code didn't fail, not that anything moved. Measure: the same key press before and after.
- Then your own eyes (pictures go outside the game's folder). Pause: two pictures a second apart, the same. Speed: the same move at a quarter. Config: the same Scenario
  with the old and the new number.
- Try what users do: pick another Scenario before the first is ready. Pause while it loads. Change a number while paused. Change
  the game's code while it runs. A Scenario that throws: the user should read why, in words.

## 9. The guide: what the next agent needs

Two files, read one after the other by every agent that works on this game. It has never seen your work. Together under 150 lines, short plain lines.

`.daichi/engine/guide.md`, true for any game with this engine:

1. How people build well with this engine: folders, scenes, what never to touch.
2. How to run a game, look at it and find errors **without disturbing the user**. Exact commands.
3. Daichi's words in this engine: what is a Scene, an Actor, a Screen, a Moment? Which kind of file, made how?
4. Numbers: how a tuning file is read, with one real line of code.
5. The shape of a Scenario and an Action.
6. Sounds, pictures, characters: which folder, loaded how.
7. What goes wrong in this engine and how to notice. What doesn't work in Daichi with this engine.

`.daichi/game/guide.md`, only this game: its files and what each does, one Scenario and one Action, whole, copied from ones that work here, and its own traps.

When you learn something while making the game, add it to the right one of the two: the next agent starts from there.

## 10. Traps others fell into

**Time**
- The game has its own pause menu and its own slow motion. Never write to the same switch the game uses.
- An engine compiled to wasm usually gets its time from the page, so the kit can hold it too: try before writing `pause`, `step`, `speed`.
- The kit holds frames, timers, `performance.now`, `Date`, CSS animations and sound. A worker runs on, by its own clock. Slow motion doesn't slow sound.
- Pause stops the sound, and some engines fight that: they show a "sound is off" button or start it again on a click. Look at a paused picture.
- A page that is hidden draws no frames. A canvas that changes size while paused goes blank: `draw()`.

**Joining**
- The engine object may be made late, twice, or thrown away and made again. Let the hooks ask for the newest each time.
- Two copies of the game may run at once (the app opens one for Play and one for Scene). Share nothing between them on disk. With an
  engine that is one process, a page load must still mean a fresh game: a process per page, or `"copies": 1`.
- An engine that packs or exports first: when the game's code changes, somebody has to do that again. Let your pack watch for it, by
  comparing file times: file events miss files that were replaced.
- **An engine with its own web export** (Godot): copy the game to `.daichi/local/…`, add your link code there, export from the copy, serve that
  with `kit.js` first. Then the game's own folder never holds anything of yours. Call `ready` when the first scene is there.

**Numbers that don't move**: a number copied into a field or a constant at the start is a slider that does nothing. So is a file the
engine reads when it compiles (`const X = preload(…)` in Godot). Some languages
read every JSON number as a float: round it where a whole number is needed.

**Things that say they worked**: engines that end with exit code 0 though a script failed; a build that succeeds with yesterday's
code; a picture taken after the frame is over, which is black. Look at the result.

**An engine with its own editor**: the user may have it open, with unsaved work. Never close it, never save over it, never
rewrite its scene files behind its back. Opening a project from a command line can rewrite many files for a newer version: try
on a copy. Keep the small files such engines write beside sources (`.meta`, `.uid`, `.import`) with their sources.

**A window of its own** pops up over what the user is doing. Run it without a window, or off screen, where the engine can.

## 11. What must never happen

- **Nothing of Daichi's in a game players get.** Never import the kit, Scenarios or Actions from the game's code. Prove it: build a
  release, then search the output for `daichi`. (The character player from `daichi content add` is the game's own code; its beats are called `daichi:signal`
  and `daichi:beat`. Those two may be there.)
- **The game runs and builds without Daichi**, and without `.daichi/`.
- **Never fetch a pack from the internet by yourself.** It is a program and it tells agents what to do. Tell the user about it; they decide.
- **Never accept a licence, sign in, buy, or install an engine for the user.** Say what is needed and what it costs, and wait. Some
  engines' terms limit what agents may do with them: if you see such a line, tell the user.
- A button that lies is worse than one that isn't there. Leave the word out of `can`, and say it in the guide.

## 12. Passing it on

Only when the user asks. Look through `.daichi/engine/` for anything of this game, a name, a path on this PC or a key, and take it out. Try the folder unchanged in
another game with the same engine. Then put it in a repository of its own, with a licence the user picks and, best, a small game in `demo/`. The link is all
others need. Is there a built-in pack for this engine? Then improving that one helps more people: say so.

## 13. Finish

Tell the user in a few plain words what works now and what doesn't, and show the Scenario playing.
