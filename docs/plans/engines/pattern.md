# The engine pattern

23 December 2026 · plan only; nothing in Daichi was changed. This page decides how every engine joins Daichi. Where a
plan beside it says something else, this page wins (section 9 lists where). The order of the work is in [phases.md](phases.md).

Marks: **[ran]** tried for real, **[read]** read in the code, **[think]** a judgement.

## 1. The answer

**Yes, Daichi can stop knowing engines, and it is not a rewrite.** Phaser and Three.js keep the code they have. About 60 code
files of 1,173 change, most of them by a few lines, plus 14 texts agents read.

What was tried on 23 December, with the real Daichi (a separate copy, unchanged) [ran]:

| Game | Engine | Who made the pack | Pack | Checks through Daichi |
|---|---|---|---|---|
| Gem Roller | **Babylon.js**, 3D web | **an agent that had only the guide, in 12 minutes** | 126 lines | 37 work, 0 fail |
| Dodge the Creeps | **Godot 4.8** (GDScript) | **an agent that had only the guide, in 16 minutes** | 497 lines | 34 work; 1 "fail" is the game rightly refusing a button outside a round |
| Coin Hop | KAPLAY, 2D web | a helper that knew Daichi's code | 39 lines | 37 work; 2 broken on purpose |
| Rock Dodge | pygame, **not a web engine at all** | the same helper | 226 lines | 34 work; 2 broken on purpose; no frame rate |

The checks: start, join, console, crashes, picture, pause, step, slow motion, the list, outlines, click, values, live numbers, sliders with
Reset and Save, Scenarios fresh and as a jump, Actions, clips, two copies at once, and a release build without Daichi in it. I ran the checks on
the first two again myself and looked at both in Daichi's own window: they play there, with their Scenarios, Configs and Scene list.
**The sliders were moved through Daichi's core, not by dragging in the Configs tab**: that tab had a fault of its own then, for the Phaser demo too
(fixed since, section 13). The guide allows small changes to a game (numbers moved to a tuning file, one object exported): 27 lines in Gem Roller, 6 in Dodge the Creeps.

The working trial is kept on this PC in `.experiments/engine-pattern/` (not in git): the kit, the four packs, the checks, pictures and each helper's findings.

So the owner's idea holds: an agent that has never seen Daichi can bring an engine with one guide, inside the user's own game,
without a new Daichi.

**What it is not:** a scene editor for every engine. Dragging things and saving them back stays Phaser's (and Three.js's for its
own scenes) until an engine's pack learns it. Everywhere else you see the list, click a thing, read its values, and the
agent makes the change.

## 2. The pattern

**One rule: a game is a page on a port, and that page talks to Daichi through Daichi's kit.**

```
 Daichi  ──opens──►  the game's page  ──►  the kit (Daichi's)  ──►  hooks (the engine pack)  ──►  the engine
 panels, saving, undo                     join, pause, pictures,       "here is the canvas",
                                          console, Scenarios…          "here is what's in the scene"
```

- A web engine is a page already.
- Any other engine shows a page too: its own web export (Godot, Cocos), its own stream (Unreal), or a small page its pack
  serves that shows the picture and hands keys back (pygame [ran]; Unity, as a card beside its own window).

Why this rule: everything in Daichi's app already works on "a page on a port". Play, Restart, Scenarios, Devices and
pictures needed **no change** to play a Python game [ran]. The other way, teaching Daichi about windows and streams, was about
20 more places in the app and a new start path in the core, and is dropped.

### The words

| Word | Is |
|---|---|
| **Engine pack** | the folder that says everything about one engine. The one word for it in plans, code and agents' texts; on screen the user reads the engine's name. Not "adapter": Daichi already has `.daichi/adapters/` (live-ops functions) and `daichi ops` for them |
| **Built-in pack** (also "ready-made") | `engines/<id>/` in Daichi, part of the program: Phaser and Three.js first, then the others. One per engine |
| **The game's own pack** (also "home-made") | `.daichi/engine/` in the game: written by the user's agent, or taken from another game or a link. Same shape. It wins over a built-in one |
| **The game's side** | `.daichi/game/`: what the pack can't know, because it is about this one game. Stays when the pack is swapped |
| **The kit** | `@daichi/kit`: Daichi's code that runs in the game's page. The only thing a pack talks to |
| **Hooks** | the few functions a pack fills in |

### The folder

**A pack says nothing about the game it sits in.** That is what makes it possible to use it again and pass it on ([phases.md](phases.md), section 2).

```
.daichi/engine/   (or engines/<id>/ in Daichi)
engine.json   plain facts (below)
link.ts       fills the kit's hooks. Phaser's and Three's say instead: use today's client
vite.mjs      optional, a Vite plugin, for an engine that keeps its running game to itself
guide.md      what every agent in the game is told: becomes the `daichi-engine` skill
brief.md      optional, ten lines for every agent's first message
characters.ts optional, web engines: draws Daichi's 2D characters. `daichi content add` copies it into the game with the player
skills/       optional, `test.md`, `audio.md`…: added to the end of that shared skill
…             whatever serves the page, for an engine that isn't on Vite

.daichi/game/     this game's side; not needed when the pack finds the engine by itself
link.ts       hands the running game to the pack, and the live values
guide.md      this game's files, its Scenarios, what goes wrong here: added after the pack's guide
```

```json
{
  "id": "babylon", "label": "Babylon.js", "dimensions": ["3d"],
  "packages": ["@babylonjs/core", "babylonjs"], "files": [],
  "code": ["ts", "js"], "skip": [], "unit": "units",
  "build": { "cmd": "npm run build", "out": "dist" },
  "copies": 2,
  "can": ["pause", "step", "speed", "scenario", "action", "config", "watch", "capture", "record", "tree", "pick", "props"]
}
```

| Field | Read by | Missing means |
|---|---|---|
| `id`, `label` | every place that names the engine | `other` |
| `dimensions` | the list where the user picks an engine; the guide. **Nothing else** (section 4) | both |
| `packages`, `files` | recognising a folder. Files are only looked at, never run | never recognised by itself |
| `code`, `skip` | the index, the watcher, "did code change" | today's lists |
| `unit` | `daichi show`, the snap steps | `px` |
| `build` | the web builder, after the target's own settings. Also what makes a release possible without a `package.json` | today's guess from `package.json` |
| `copies` | `1`: Daichi doesn't open a hidden second copy; Scene view uses the running game; several screens at once and side by side aren't offered | 2 |
| `can` | the app hides what isn't there. Phaser and Three.js say `["all"]`: exactly today's app | **it only plays.** A half-done pack shows no buttons that do nothing |
| `kit`, `madeWith`, `from` | the card in Settings: the kit and the engine version it was made with; where it was taken from (Daichi writes that one) | 1; not shown; made here |

`can` lives here and nowhere else: the app must know before the game runs, and two lists would disagree. How the game starts
stays in `project.json` `run`, as now.

### The kit

One call when the page loads, one when the game is up. Every hook is optional; a missing one means "can't".

| Hook | Gives the user |
|---|---|
| (none, just joining) | plays; console, crashes, speed; pause, step, slow motion; opening on a Scenario; live Configs |
| `canvas`, `draw`, `picture` | pictures and clips, also while paused |
| `game`, `busy`, `point` | Scenarios and Actions written in JavaScript |
| `tree`, `rects`, `pick`, `props` | the list, outlines, clicking a thing, its values |
| `pause`, `step`, `speed` | the same, for an engine whose time isn't the page's |
| `scenario`, `action`, `config` | Scenarios, Actions and numbers for an engine that isn't JavaScript |

Two ways in, one kit: on Vite, Daichi's own Vite config adds it (the game's files stay as they are); any other page loads one
plain file, `kit.js`, first.

**The kit is the promise.** Packs never see Daichi's messages, so those stay free to change. `KIT = 1`; hooks are only added,
never changed; a hook that must change gets a new name. Freeze it after two more real engines used it, not before.

## 3. Who owns what

| Daichi, the same for every engine | The engine pack | Phaser's and Three's own, stay where they are |
|---|---|---|
| All tabs, the panels, saving, undo, drafts | how to recognise, run, build | drawing scenes without the game (`stage`) |
| Numbers: `<id>.tuning.json` | where things are in the running game | the scene editor with handles |
| The words: Scenario, Action, Config, Moment… | what those words mean in this engine | `.scene.json`, `.actor.json` (the numbers in them are the engine's own) |
| Characters: making, posing, films | how a character plays in the game | the property table, hand edits of code |
| Study, Design, Directions, Releases, Studio | the guide | their loaders, copied into games that ship |

About 24,500 of the runtime's 35,900 lines already name no engine [ran, counted].

## 4. 2D and 3D

**The owner's idea, "a game is 2D or 3D, and the engine is a separate choice", is right as a way to choose, and wrong as a switch
inside Daichi.**

- When a user starts a game: 2D or 3D, then the engines for it, then "Another engine…". It is a filter for the list, not saved.
- Inside, nothing asks "is this 2D?". Most engines do both, many games mix them, and a saved answer goes stale. The running
  game says how its space works: `axes` (2 or 3) and `unit`, in a message it already sends. The fields show X, Y or X, Y, Z from that.
- Animation picks its screen by the character (rig, pictures, 3D model), as it does now.
- Honest limit: **Daichi doesn't change when you change engine; the game does.** Scenes and code don't come along. Numbers, sounds, pictures,
  characters, plans and designs do.

This also repairs three faults Three.js games have today [read]: a 3D position shows as 0, 0 and typing X drops Y and Z
(`Inspector.tsx:279-335`); the snap of 8 pixels becomes 8 metres (`three/editor.ts:287`); `daichi show` can't see the camera move in or out.
Size: 13 files, 12 of them small.

## 5. Phaser and Three.js on the pattern

**They get packs that point at today's code. Nothing moves.**

- `engines/phaser/`: `engine.json`, the guide parts, and "the client is `runtime/src/link/client.ts`". `engines/three/`: the same with `client.three.ts`.
- They don't go on the new kit. Their own clients do more (editing), and swapping them is exactly how Phaser would get worse.
- Why nothing moves: shipped games hold copies of loader files named by where they sit in `runtime/src`; moving them would rename files inside users'
  games. Games that depend on `@daichi/runtime` import those paths too.
- Rule: **`"can": ["all"]` is exactly today's app**, and only these two say it. A game without a pack whose page joins as Phaser or Three.js counts as that engine:
  Phaser in a subfolder or a shared package is recorded as "other" today and works only because the Vite plugin guesses [read: `init.rs:22`, `vite/link.ts:65`].

The proof for "nothing changed": with the trial's plugin and no home-made pack, the page, the client and the runtime files served to a Phaser and a Three.js
game were byte for byte today's, apart from Vite's random token [ran].

**The hole:** no test today plays a real Phaser or Three.js game through the link, and none opens Play or Scene view. So phase 0 comes first.

## 6. What the user sees

No new screens. Three that exist:

| Where | What |
|---|---|
| **Starting a game** (the folder dialog) | one row, only when Daichi doesn't recognise an engine: 2D or 3D, then the engine, "Another engine…", or "Not sure yet" (the default) |
| **Settings › Project** | the engine, what works with it, and a button to add more |
| **Play and Scene view** | plain words with one button when something isn't there: "Daichi doesn't know this engine yet." → **Teach it**, which starts the agent with the skill |

While the agent works, the user sees its chat, as for every other job. Buttons an engine can't do aren't there; nothing nags.

## 7. What changes in Daichi

Moved to [phases.md](phases.md): eight phases, each with what is built, where, what we need for it and when it is done. Older text that says "step" means:

| Step | Is now |
|---|---|
| 0 | phase 0 |
| 1 | phase 1 |
| 2, the first message and the guide | phase 2 |
| 2, the other 13 texts | phase 5 |
| 3 | phase 2 |
| 4 | phase 3 |
| 5 | phase 5 |
| 6 | phase 7 |
| (new) use it again, pass it on | phases 4 and 6 |

## 8. How the pieces are kept simple

Left out on purpose. Add one only when a real game needs it.

- `view: window`, `view: frames`, `DAICHI_LINK`, `restart`, `hello.can`, `pick` as a message, `.scenario.json`: the page rule makes them unnecessary.
- A shop of packs with accounts, stars or reviews; packs that update by themselves; a pack that builds on another pack; several engines in one game. (Using a pack
  from another game or a link is in: phases 4 and 6. The list is one page in the repository.)
- Any check that a pack is complete or right. The agent looks with `daichi link`.
- A saved 2D/3D setting. A scene editor for every engine. Moving a game from one engine to another.
- Daichi's character player written again in other languages: they get pictures ([phases.md](phases.md), phase 7). Web engines share the one player (phase 5).

## 9. What this changes in the seven plans

Everything they found out about their engine stands. These parts are replaced:

| Plan | Replaced |
|---|---|
| All web plans | their own `clock`/`page`/`web`/`hold` files: the one kit. When to connect: at page load, one `hello`. Daichi's own timers: a line the plugin adds, no change in core files. Numbers: no copied loader. Speed: the page's clock. `Link.onReopen`: inside the kit |
| All plans, "Changes in Daichi" | `Engine::X`, labels, detection, skills, skip lists: now `engine.json` and `guide.md`. No Rust per engine |
| PixiJS | its level 3 (writing numbers back into code) waits; the kit's `props` comes first |
| Babylon.js | `core/real.ts` isn't needed |
| Cocos | its proxy becomes: the pack serves the page and loads `kit.js` |
| Godot | the page way stays, as the pack's own program; `.scenario.json` becomes a small `.scenario.js` card with an empty `run`. `daichi anim export … --godot` becomes `daichi anim export`, which names no engine; the pack makes Godot's file from it. C# games: the card, like Unity |
| Unity | the bridge moves out of the core into the pack's own program, which also serves the card. The questions to Unity stay |
| Unreal | already works this way; its runner is the pack's program |

## 10. Safety

- Opening a folder still runs nothing of the game's [read]. A pack is only read then. Its programs run when the user opens Play, **opens Scene view** (it starts the
  game by itself for every engine whose scenes Daichi can't draw, `SharedScene.tsx:199`), or presses Build: the same moments as the game's own commands today.
- Packs never get Daichi's main key, only the link's own token, which opens one project's link and nothing else.
- `guide.md` of a downloaded game is text agents read, as a game's own sections are today. Nothing new.
- A pack from a stranger is a program from a stranger. What we do about it: [phases.md](phases.md), phase 6.
- The game's check commands and Actions get Daichi's main key today (section 13). Repaired in phase 2, before packs travel.
- Nothing of Daichi's in a released game: the kit is only added when Daichi runs the game. Both trial games' release builds were searched [ran].

## 11. Risks

| Risk | What we do |
|---|---|
| Phaser gets worse without anyone seeing | phase 0, and `can: all` = today's app |
| Packs lean on the kit, and the kit must change | hooks only added; freeze after two more engines |
| A library that keeps its own clock, a worker, a video | the pack's own `pause`, `step`, `speed`; or it leaves `pause` out of `can` |
| An agent claims a part works when it doesn't | the guide says look at pictures; the user sees the game anyway |
| Engines whose web build needs threads may stay black in Scene view | [think]; not tried. Godot's build without threads works |
| A one-process game can't be open in Play and Scene at once | `copies: 1` |
| Somebody goes back to an older Daichi: it can't open a game with a new engine name, and one such name empties its whole list of recent games [read, `daemon/mod.rs:215`] | phase 1: the list keeps the old three names and puts the real one beside it |
| Agents stop to ask before they run an engine's commands | not a problem: Claude Code, Codex and Antigravity are started so that they don't ask [read]. Codex's fence may still block an engine's cache folder or downloads [think]; tried in phase 2 |
| Big games: exporting on every change is slow | not measured |

## 12. For the owner to decide

In [phases.md](phases.md), section 4. First of all the rule "Games are web only (Phaser, Three.js). Never build with Unity, Godot or Cocos." in `CLAUDE.md` and
`CONTRIBUTING.md`: until it is changed, agents working on Daichi will refuse new engines.

## 13. Found on the way, not about engines

| What | Where |
|---|---|
| **Fixed 23 December [ran]:** sliders in the Configs tab didn't reach the game, and Save failed, when the numbers are in the game's own `.tuning.json` (the demo included) | `crates/core/src/daemon/configs.rs` |
| `daichi run restart` right after `project.json` changed still starts the old command [ran, by a helper] | `procs.rs` / `daemon/project.rs` |
| An Action run without inputs (a command, not the button) doesn't get its defaults, so `coins += inputs.amount` adds nothing sensible [ran, by a helper] | `runtime/src/link/actions.ts` |
| **Fixed 23 December [ran]:** starting or restarting a game stopped any program on its port, also another project's. Now only a copy of the same game is stopped; otherwise the game takes the next free port, also when its command reads `PORT`. The app's "Stop the other one" button still frees the port. On Windows Daichi can't tell whose a program is, so it stops none | `procs.rs`, `runtime_pkg.rs`, `run.rs`, `RunState.tsx` |
| Phaser: a picture while paused fails [ran] | `runtime/src/phaser/devlink.ts:592-599` |
| Speed does nothing in a Three.js game with its own loop [read] | `runtime/src/three/devlink.ts:418` |
| `crates/engine/src/anim-tool.js` is older than its source: deleting a joint behaves differently [ran, by a helper] | `npm run build:lint -w @daichi/runtime` |
| Gate commands and Actions without the game get Daichi's main key in their environment [read] | `checks/gate.rs:50`, `actions.rs:124`; phase 2 |

## 14. What was not tried

- PixiJS and PlayCanvas with the kit (only with their own trial code); Unity and Unreal at all.
- Phones, macOS, Windows. Big games. Dragging things in Scene view for any new engine.
- A weaker agent than the one used here (both test agents ran on the same strong model as this session).
- The guide's last corrections, after the two test runs.
- One pack in two games, and the split into `.daichi/engine/` and `.daichi/game/`. The trial's packs mix both.
