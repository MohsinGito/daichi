---
name: daichi-bring-engine
description: Load when Daichi can't show or jump around in this game because it doesn't know its engine, when the user wants to use another engine, or to add to or fix the game's engine folder (`.daichi/engine/`). How any engine is joined to Daichi, step by step.
---

# Bring your own engine

What Daichi knows about this game's engine is in one folder of the game, `.daichi/engine/`: the **engine pack**. You write it; no new Daichi is
needed. What is only about this one game goes beside it, in `.daichi/game/`, so the pack serves the user's next game too.

The user picked the engine because they like it. Keep building the game the way that engine's people build games. The pack only lets Daichi
start the game, talk to it, and tell the next agent how things are done here.

You don't have to do all of it. **One real situation of the game that opens from Daichi is already worth having.** Each part after that
switches on one more thing for the user. Leave out what can't work, and say so.

| Beside this file | Read it |
|---|---|
| `hooks.ts` | before you write a link: the whole contract |
| `other-engines.md` | now, when the engine isn't JavaScript, makes its page with a build of its own (Godot, wasm), or isn't web at all |
| `code-json.md` | when you come to step 7 with a JavaScript engine: writing changed values back into the game's code |

## 1. A game is a page

**Daichi shows every game as a page on a port. In that page runs Daichi's kit, and your small file that tells the kit where things are.**

Loading the page is **a fresh start of the game**. Daichi opens it with things in its address (`?daichi=game&scenario=boss…`), and the kit reads
them. Opened without them it is the plain game, with nothing of Daichi in it.

The kit does the talking: it joins, holds the page's time for pause, takes pictures and clips, reports the console, crashes and speed, opens
Scenarios. You never send a message yourself.

| Where in the app | What the user does there | What it needs from you |
|---|---|---|
| Play | plays; pause, one step, slow motion | the page. Time is held for you when the engine takes it from the page |
| Play › Scenarios | jumps to a situation ("boss fight, full health") | `game` (or `scenario`), and a file for each |
| Play › Configs | drags a slider and feels the change at once | numbers in `<id>.tuning.json`, read where they are used |
| Play › Actions | presses "Give 1000 coins" | a file for each |
| Play, live numbers; Console | sees values, errors, frames a second | `watch`; the rest comes with the kit |
| Play › Scene, Pick | sees what is on screen, clicks a thing, reads its values | `tree`, `rects`, `pick`, `props` |
| the same | changes a value, which Daichi writes into the game's code | `set`, `source`, `code.json`: JavaScript engines only. For scenes in files of the engine's own: `other-engines.md` |
| Studio | pictures and clips of the game | `canvas`, or `picture` |
| Build | a release to give to players | a command, and the folder it fills |

## 2. The two folders

```
.daichi/engine/       true for any game made with this engine
  engine.json         plain facts
  link/index.ts       joins the running game (loaded first in the page)
  guide.md            how to build with this engine. Every agent in this game gets it as the skill `daichi-engine`
  guide/              optional: this engine's own part of Daichi's other skills (section 8)
  code.json           optional: how its code makes things (JavaScript engines)
  …                   whatever else the pack needs: a page server, the engine's own side of the link, a release script

.daichi/game/         only this game
  link.ts             hands over its running game; its live numbers
  guide.md            its files, its own traps. Added to the same skill
```

**Nothing about this game in `.daichi/engine/`**: not a name of its files, scenes, enemies or numbers. Ask of each line: would it be right in another
game made with this engine? If not, it goes in `.daichi/game/`.

`daichi engine` says which engine Daichi has for this game now, whether it is the game's own pack, and which packs the user's other games have. Is
there one for this engine, `daichi engine use <that game's folder>` copies it here. With a pack in place write `.daichi/game/`, and add to the pack
only what it can't do yet.

**`engine.json`**. Only `id` and `label` must be there:

```json
{
  "id": "excalibur",
  "label": "Excalibur",
  "dimensions": ["2d"],
  "packages": ["excalibur"],
  "unit": "px",
  "can": ["pause", "step", "speed", "scenario", "action", "config", "watch", "capture", "record"]
}
```

| Field | Says |
|---|---|
| `id`, `label` | a short name for files (the same in `project.json`), and the name people know |
| `dimensions` | `"2d"`, `"3d"` or both |
| `packages`, `files` | what shows that a game uses it: an npm package it needs, a file at its root (`project.godot`) |
| `code` | endings of code files besides TypeScript and JavaScript: `["gd"]` |
| `skip` | names of folders the engine fills by itself (caches, imports, builds), wherever they are. Daichi watches the game's files: a missed cache folder is thousands of changes |
| `unit` | what a distance is counted in: `px`, `m`, `units` |
| `run` | how such a game's page starts, for an engine with no Vite: `{ "cmd": "… $PORT", "port": 5190 }` |
| `build` | `{ "cmd", "out" }`: how a release is made, and the folder it fills. Left out: the `build` script in `package.json` |
| `program`, `scenes`, `write` | only for an engine with a program to install, or with scene files of its own: `other-engines.md` |
| `copies` | `1` when a game can't be open twice at once |
| `from` | the game this pack was copied from. `daichi engine use` writes it |
| `can` | what works **today**. The app offers only these: `pause`, `step`, `speed`, `scenario`, `action`, `config`, `watch`, `capture`, `record`, `tree`, `pick`, `props`. Add a word when you have seen it work; the commands below work without it, so don't forget it. `daichi link` shows the list |

**`.daichi/project.json`** has `"engine": "<id>"`, the game's `name`, the size it is made for (`design`), and how this game's page starts, `run.client`. Daichi filled in a guess when it first opened the
folder: put the real name and size there, or you look at a wide game through a phone.

`.daichi/local/` is Daichi's own and not in git: its copy of the kit is in `.daichi/local/kit/`, put there each time Daichi starts the game. Read it if you like, don't change it.
Whatever you build or export for the page goes in a folder of `.daichi/local/` too, never among the game's own files.

## 3. How the page starts

`run.client` in `project.json`:

- **On Vite**: `"run": { "client": { "vite": ".", "port": 5173 } }`, `vite` being the folder with the page. Daichi starts Vite with the game's own config and puts the
  kit and your two links into the page. Nothing changes in the game.
- **A folder with an `index.html`**, no bundler: Daichi's small server does the same.
  `"run": { "client": { "cmd": "node .daichi/local/kit/serve-folder.js . $PORT", "port": 5190 } }`
- **A page that is built or exported first**: `other-engines.md`.

For the next game, `engine.json` has what stands inside `client` as its own `run`: `"run": { "cmd": "node .daichi/local/kit/serve-folder.js . $PORT", "port": 5190 }`. Not needed on Vite.
Is the port taken, Daichi starts the page on another: that is why the command says `$PORT`.

A page that isn't on Vite: `.ts` works in your links without a build step (types only: no `enum`, no JSX), with `@daichi/kit` and files beside them
(`"../engine/link"`) to import. Another npm package or a file only the game's bundler understands can't be imported there.

## 4. The link

It has two halves:

```ts
// .daichi/engine/link/index.ts: any game made with this engine
import { type Hooks, join } from "@daichi/kit";
import type { Engine } from "excalibur";

const daichi = join({ id: "excalibur", version: "0.31" });      // at once, so an error at the start is seen too

/** The game's side hands over each running game, with what only it knows. */
export function connect(engine: Engine, own: Hooks = {}) {
  daichi.ready({
    game: engine,
    canvas: () => engine.canvas,
    busy: () => !engine.isReady(),
    ...own,
  });
}
```
```ts
// .daichi/game/link.ts: this game
import { watch } from "@daichi/kit";
import { connect } from "../engine/link";

const { game } = await import("../../src/main");                // after the kit, which the pack's link brought
connect(game.engine, { game });
watch({ score: () => game.score, gems: () => game.gemsLeft });
```

**Many engines can be found without the game's help** (a global, a list the engine keeps, a function of it you wrap before the game starts, an event). Then the pack calls `ready` by itself,
and the game's side only adds to it: export a function that keeps what the game gives and calls `ready` again. Daichi opens nothing before `.daichi/game/link.ts` has run, so you needn't wait
for it. The game's side imports from the pack, **never the other way round**: that is a circle, and Vite then stops loading the page again when code changes.

On Vite import the game's own module by the same path its page uses, or it runs twice. If the game keeps everything in a closure, add one small thing to it that it could use itself: an exported
`game`, a function `startLevel(id, state)`. Not a Daichi word in it.

To check its types, give `tsc` a `tsconfig.json` in `.daichi/local/` with `"paths": { "@daichi/kit": ["./kit/kit/index.ts"], "@daichi/runtime/*": ["./kit/runtime/*.ts"] }`.

Every hook is optional: one you leave out means "can't". In the order they are worth having:

| Hook | For |
|---|---|
| `canvas` (or `picture`) | pictures and clips |
| `game` | what a Scenario's and an Action's `run` gets: whatever helps to drive the game |
| `busy` | something is still on its way (a tween with an end, a load), so a Scenario is pictured when it is really there |
| `tree`, `rects`, `pick` | the list, the outlines, clicking a thing |
| `props` | a thing's values |
| `set`, with `source` in `tree` | changing one: `code-json.md` |
| `draw` | the same moment drawn again while the game stands still. Without it one frame runs in which no time passes, mostly enough |
| `seed`, `scene`, `numbers`, `point`, `asset` | nice to have |
| `editor` | handles in Scene view. Last, if at all |

Ask the engine for its state each time a hook is called. Keep no copies, and don't lean on its events: several engines drop every listener when a scene changes. When the game makes a new engine object,
call `ready` again.

## 5. Scenarios, Actions, numbers

Files of the game's Daichi folder, never imported by the game.

```ts
// .daichi/scenarios/gameplay/boss.scenario.ts            groups: screens, gameplay, vfx
export const name = "Boss fight, full health";
export const inputs = { hp: { type: "number", label: "Health", default: 100 } };
export async function run(game, daichi, inputs) {         // `game` is your hook's
  await game.startLevel("boss", { hp: inputs.hp });       // through the game's own code: never a fake picture of it
  await daichi.until(() => game.boss?.awake, "the boss to wake");
}
```
```ts
// .daichi/actions/player/give-coins.action.ts
export const name = "Give coins";
export const inputs = { amount: { type: "number", label: "How many", default: 100 } };
export function run(game, inputs) {
  game.player.coins += inputs.amount;
  return `Coins: ${game.player.coins}`;
}
```

After a Scenario the player has the controls. The toolkit `daichi` has `until`, `settled`, `press`, `tap` and more; chapters and events are in the skill `daichi-test`.

**Numbers** are `<id>.tuning.json` in the game's source:

```json
{ "values": { "run": { "speed": 240 } },
  "knobs": { "run.speed": { "name": "Run speed", "says": "How fast the hero runs", "min": 50, "max": 600, "unit": "px/s" } } }
```

- **On Vite** the game imports it, and nothing else is needed: `import { values as hero } from "./hero.tuning.json"`. While the game runs, the kit puts each new number into that same object.
- **On any other page** they come to your `config` hook, and you hand them to the game. Without the hook the page loads again when a number is saved.

Either way the game reads the number where it is used (`hero.run.speed` in the update), not once at the start. The numbers are the game's own: it ships the file. One that only counts when a level
starts says so in its `says`; `"see": "boss"` beside `values` names the Scenario to feel them in.

## 6. The order to work in

See each one work before the next. Stop where it stops being worth it, and say where.

1. **The page starts from Daichi**: `engine.json`, `run.client`, `skip`. `daichi link open`, then look at `daichi link shot`.
2. **It joins**: `join`, `ready({ canvas, game })`. The console, crashes, speed, pictures and clips come with it.
3. **One real Scenario**, deep in the game, not its title. The first thing worth showing the user.
4. **Pause, step, speed**: everything must stop: movement, timers, effects, sound. Look (section 7).
5. **Numbers**: one tuning file with three or four that matter.
6. **Two Actions** that help to try this game, and its **live numbers**.
7. **`tree`, `rects`, `pick`, `props`**, then writing values back.
8. **A release**: `build` in `engine.json` when there is no `build` script. Run the command yourself, search what it made for `daichi` (there must be none), and see it play from a plain
   file server. The app runs the same command once the user has made a target in its Build tab.
9. **The two guides** (section 8).

How to find out how the engine does a thing: read the docs and the source of the version **this game** uses (web engines have theirs in `node_modules`). For each hook ask one question: where does the engine keep this? Then write a
small probe and look, before the real thing. Keep private names of the engine in one place, that does nothing when they are gone.

**Daichi's 2D characters** (skill `daichi-animation`), when the game wants one and the engine can draw triangles of a picture: Daichi plays the moves, your part only draws. Write `.daichi/engine/loader/characters.ts`;
`daichi content add characters` then copies it into the game with what it imports, and the game says `import { characters } from "<loader>/characters"`.

```ts
import { character2d } from "@daichi/runtime/rig/character";
import { pictureOf, RigFiles } from "@daichi/runtime/rig/files";
import { rigFiles } from "@daichi/runtime/rig/gameFiles";
import type { Run } from "@daichi/runtime/rig/runs";
import type { ShippedRig } from "@daichi/runtime/rig/shipped";
import { Thing } from "the-engine"; // what stands in its scenes

export class Character extends character2d(Thing) {
  constructor(id: string, file: ShippedRig) {
    super();
    this.become(id, file);
  }
  /** Each frame: these triangles, in this order, cut from `pictureOf(this.live.file)`, an <img>. */
  protected override show(runs: readonly Run[]): void {
    // run.positions: x, y of each point in pixels, y up, the feet at 0, 0 · run.uvs: 0, 0 is the picture's top left
    // run.triangles: three points each · run.color: r, g, b, a to multiply with · run.blend: "normal", "additive"…
  }
  /** "daichi:signal" and "daichi:beat": an event of the engine, for the game's rules. */
  protected override tell(event: string, what: object): void { this.emit(event, what); }
  /** A point of the scene in those pixels, and back. */
  override toRig(x: number, y: number) { return { x: x - this.x, y: this.y - y }; }
  override toScene(x: number, y: number) { return { x: this.x + x, y: this.y - y }; }
}

class Characters extends RigFiles {
  /** A loaded character: `await characters.load(["wren"])` came first. */
  make(id: string): Character {
    const made = new Character(id, this.rig(id));
    made.play("idle");
    made.advance(0);
    return made;
  }
}
export const characters = new Characters(rigFiles);        // a game that isn't on Vite: { "/src/wren.rig.json": () => fetch(…).then((r) => r.json()) }
```

`play`, `queue`, `wear`, `aim`, `hitsAt` and the beats come with it. Whoever owns the frame calls `made.advance(seconds)`. Compare it with Daichi's own picture: `daichi show move:<id>/idle`.

## 7. See it work

You have a hidden copy of the game of your own. The user's is never touched.

| Command | |
|---|---|
| `daichi link open` | opens it as the app would, joined, from nothing (starts the game's page when it isn't running). Also `--scenario boss --inputs '{"hp":5}'`, `--edit` as Scene view, `--size 1280x720`, `--touch` as on a phone (`click` and `drag` are then a finger's) |
| `daichi link` | the engine, and what each open page of the game has told Daichi: time, things, numbers, Scenarios, errors. The app's own are there too (`game`, `scene`) |
| `daichi link shot before` | a picture; prints its path. Open it |
| `daichi link click 200 300`, `daichi link move 200 300`, `daichi link drag 100 400 300 400 500`, `daichi link key ArrowRight 500` | plays (the last number is how long, in ms), and says what changed in the list and the numbers. Movement it doesn't tell while the game runs: look at a shot |
| `daichi link send '{"type":"pause"}'` | what the app's buttons send: also `play`, `step`, `{"type":"timescale","scale":0.25}`, `{"type":"scenario","id":"boss"}`, `{"type":"action","id":"give-coins","inputs":{}}`, `{"type":"pick","x":200,"y":300}`, `{"type":"select","id":"…"}`, `{"type":"capture","name":"a"}`, `{"type":"record","action":"start","name":"a"}` and `"stop"` (into `.daichi/studio/captures/`) |
| `daichi link things` | everything in it: id, name, the line that made it; its outline too while it stands still |
| `daichi link set 17 x 120` | changes a value in your copy, of all that was made in the same place, and says whether the user can change it in the app: where it stands in the game's code, or in one of the engine's own files. The files stay as they are |
| `daichi link eval "__daichiHead.game.score"` | JavaScript in its page; `__daichiHead.game` is what your `game` hook gives. Don't import the game's modules there: a second game may start, and you measure that one |
| `daichi config list`, `daichi config set hero.run.speed 400` | a number, as the slider changes it; the game has it a moment later. It is saved in the file: set it back |
| `daichi run list`, `daichi run logs client`, `daichi run restart client` | the port; what the page's program printed; start it again after you changed that program |
| `daichi check` | whether the files can be read, your `engine.json` and `code.json` too |

A new link, Scenario or `project.json` counts at the next `daichi link open`. A new package that only your link imports makes Vite pack it once: the console is full of errors ("Outdated Optimize Dep"). Open again.

A Scenario sent to a running game jumps there in it, so what the game keeps for itself stays; the app does that only with one that says `quickJump` (skill `daichi-test`) and else loads the page fresh, as `open --scenario` does.

"It took the message" means your code didn't fail, not that something moved. **Measure**:

- Pause: a picture, then `{"type":"select","id":null}` three times (each draws the moment again), and a second picture: the same. Does something creep, the engine counts drawings as time: write `draw`.
- Speed: how far something goes in a second of real time (`__daichiHead.clock.real.now()` is that time) at 1 and at a quarter. A machine without a graphics card draws slowly, and can't go faster.
- A number: the same Scenario with the old and the new one.

Then what users do: another Scenario before the first is there; pause while it loads; a number changed while paused; the game's code changed while it runs; a Scenario that throws.

## 8. The guides: what the next agent needs

The next agent has never seen your work and reads both, one after the other, as the skill `daichi-engine` (made of them when an agent starts; `daichi install` does it now). Together under 150 short, plain lines.

`.daichi/engine/guide.md`, true for any game with this engine: how people build well with it (folders, scenes, what never to touch by hand); how to run a game, look at it and
find errors, exact commands; Daichi's words in this engine (what is a Scene, an Actor, a Screen, a Moment, and in which kind of file); how numbers are read, with one real line; the shape of a Scenario and an Action; where sounds, pictures
and characters go and how they are loaded; what a game must hand over in `.daichi/game/link.ts`; what goes wrong and how to notice; what doesn't work in Daichi with it.

`.daichi/game/guide.md`, this game: its files and what each does, one Scenario and one Action that work, its own traps.

**`.daichi/engine/guide/`** comes later, when `guide.md` gets long. Daichi's other skills are written for any engine.
`guide/test.md` in the pack takes the place of the general example in the skill `daichi-test`, and so for each:
`content`, `config`, `play`, `ui`, `feel`, `audio`, `art`, `animation`, `retention`. A skill that has no such place
gets the part at its end. Read the skill as it is now, and write only what is different here, with code that works,
from a `##` heading on. `guide/brief.md` is two or three lines (a list) that every agent reads before its first
change: keep it for what they would otherwise get wrong.

## 9. Traps others fell into

- **Time.** The game may have a pause menu and slow motion of its own: never write to the same switch. The kit holds frames, timers, `performance.now`, `Date`, CSS animations and sound of the page; a worker runs
  on, by its own clock. An engine may say "sound is off" while paused, or start its sound again on a click: look at the paused picture, and hide such a thing with a line of CSS from your link, but only
  while `__daichiHead.clock.held`: players may really see it, and then so must the user.
- **Joining.** The engine object may be made late, twice, or thrown away; hooks that ask for the newest each time don't care. Daichi asks four times a second, also while the game goes from one scene to the
  next: a hook, and a live number, must find nothing there without falling over.
- **Two copies** of the game are often open at once (Play and yours). Share nothing between them on disk.
- **Numbers that don't move**: a number copied into a field at the start.
- **Things that say they worked**: a build that made yesterday's code; a picture taken after the frame was over, which is black. Look at the result.

## 10. What must never happen

- **Nothing of Daichi's in a game players get.** The game's code never imports the kit, a Scenario or an Action, and it runs and builds without `.daichi/`.
- **Never accept a licence, sign in, buy or install an engine for the user.** Say what is needed and what it costs, and wait. Some engines' terms limit what agents may do with them: tell the user when you see such a line.
- **Never fetch a pack from the internet by yourself.** It is a program, and it tells agents what to do. Tell the user about it; they decide.
- A button that does nothing is worse than none. Leave its word out of `can`, and say so in the guide.

## 11. Finish

Tell the user in a few plain words what works now and what doesn't, and which Scenario to open first.
