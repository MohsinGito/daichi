# The engines

One folder for each game engine. Everything Daichi knows about an engine is in its folder; `crates/`, `kit/` and `runtime/` name none.
A game says in `.daichi/project.json` which engine it has (`"engine": "phaser"`). One without a folder here is fine too: the game opens and plays, and an agent can write its folder in the game
itself (below).

## What a folder holds

| Part | What it is |
|---|---|
| `engine.json` | the facts: its name, what says that a game uses it, its unit, what Daichi can do with a running game |
| `code.json` | how its games' code is written: what makes an object, sets a value, loads a picture |
| `link/` | says where things are in the running game: what is on screen and where, what a click means, how to draw it again. `index.ts` is loaded first in the game's page |
| `editor/` | Scene view: handles, dragging, and what a drag writes |
| `stage.ts` | draws one scene, screen or actor in Daichi's own page, without the game |
| `loader/` | becomes the game's own code with `daichi content add`: `index.ts` opens the content files, `characters.ts` draws Daichi's 2D characters (what they do is shared, in `runtime/src/rig/`). An engine may have only the second |
| `demo/` | a small finished game, to try things on |
| `test/` | the games `npm run test:engines` plays, and what they answered |
| `guide.md`, `guide/` | what agents read in every such game: how to build with this engine ([below](#the-guides)) |
| `package.json` | the engine itself as a package, for types and unit tests (`*.test.ts` beside the code) |

A part an engine doesn't have is simply not there: Three.js has no `stage.ts` yet. Which other files a folder has is up to the engine.

**An engine whose games Daichi can't run yet** has only its facts, with an empty `can`, and its guide: `unity/`. The app then says so in Play and in every tab that needs the running game, and
offers nobody to teach it; pictures, characters, design and the agent work as for any game. The guide says what an agent does without Play. What was never tried with the engine itself isn't written as if it was.

## The same folder in a game

A game can bring its engine itself: `.daichi/engine/` has exactly this shape, and wins as a whole over a folder here with the same id. Beside it is `.daichi/game/`, what is only about that game:

| In `.daichi/game/` | |
|---|---|
| `link.ts` | loaded after the engine's `link/index.ts`: hands over the running game where the engine's side can't find it by itself, and says the live numbers (`watch` from `@daichi/kit`) |
| `guide.md` | what an agent must know of this game; added to the skill `daichi-engine` |

A game whose engine is here may have `.daichi/game/` too. Nothing of the game goes in the engine's folder, so the same folder works in the next game: the app and `daichi engine use` copy it there. An agent writes both with the skill
`daichi-bring-engine` ([sections/bring-engine-skill.md](../sections/bring-engine-skill.md)): the guide for whoever adds an engine, here or in a game. `tests/engines/own/yard` is a small game that
does it, without Vite and with an engine that runs in a worker.

Daichi runs nothing of a game's folder when the game is opened. Its code runs where the game's own does: in the game's page, and in the commands `run` and `build`, when somebody plays, shows
or builds the game. Neither gets Daichi's key; a page has one that opens its own link and nothing else.

## `engine.json`

```json
{
  "id": "phaser",
  "label": "Phaser",
  "dimensions": ["2d"],
  "packages": ["phaser"],
  "unit": "px",
  "can": ["pause", "step", "tree", "pick"]
}
```

| Field | What it says |
|---|---|
| `id`, `label` | the folder's name, as `project.json` writes it, and the name people know. Only these two must be there |
| `dimensions` | `"2d"`, `"3d"` or both |
| `packages`, `files` | how a game shows that it uses this engine: an npm package it needs, or a file it has (`project.godot`, `*.uproject`). Daichi looks for them only while `project.json` names no engine, then writes it there, with how the page starts |
| `code` | endings of code files besides TypeScript and JavaScript: `["gd"]` |
| `scenes` | endings of the files the engine keeps its own scenes in: `["level"]`. Daichi lists them in Play › Scenes as `<folder>.<name>`, and opens one alone with `?daichi=scene&scene=<folder>.<name>` |
| `write` | `{ "cmd" }`: puts a value the user changed into such a file (below) |
| `skip` | folders the engine fills by itself, by name, wherever they are in the game. They aren't read, watched or copied, like `node_modules` and `dist` anywhere |
| `version` | `{ "file", "after" }`: where a game says which version of the engine it is made with: the word after `after` in that file (`*` in its name stands for anything). Settings and `daichi engine` show it when it begins with a number |
| `source` | the folder the engine takes a game's files from, such as `Assets`: what Daichi puts in a game goes there. Left out: the game's `src/`, else its top folder |
| `unit` | what a distance is counted in. "units" when left out. The app's grid steps follow it: 4 to 32 for `px`, 0.1 to 1 for anything else |
| `tuning` | where a game's first numbers file goes, from its root. Left out: `tuning/` in its source |
| `run` | for an engine that isn't on Vite: how a game's page starts, as in `run.client` of `project.json`. Daichi writes it there when it finds the engine |
| `build` | `{ "cmd", "out" }`: how a release is made and the folder it fills, from the game's folder. Left out: the `build` script in the game's `package.json` |
| `sheet` | `{ "cmd" }`: for an engine without a character player, which gets a rigged character as pictures (`<id>.sheet.json` and its `<id>.png`). The command makes the engine's own file of them, or takes it away when `$FILE` is gone. Left out: the game reads `<id>.sheet.json` itself |
| `program` | `{ "find", "page" }`: a program a person installs by themselves, that the game can't be opened without (below) |
| `copies` | `1` when a game can't be open twice at once |
| `from` | only in a game's own folder: the game it was copied from. Daichi writes it |
| `can` | what Daichi can do with a running game; the app shows only these (below). Empty in a folder here: Daichi can't run its games yet |

`can` is a list of these words. Without one its button, tab or list isn't in the app, so write only what works; nothing at all is a game that plays when it has a page, in an app that shows just that.

| Word | What the app has with it |
|---|---|
| `pause`, `step`, `speed` | the buttons over the game |
| `scenario`, `action`, `config`, `watch` | the tabs beside the game, and its live numbers. Not one of these needs a hook, but `scenario` is only as good as what `game` gives it |
| `capture`, `record` | a picture, a clip |
| `tree` | the list of what is in the game, and Scene view |
| `pick` | Pick over the game, and a click in Scene view (`pick`, `rects`) |
| `props` | the values of what is picked (`props`) |
| `edit` | the tools and handles in Scene view (`editor`) |
| `content` | scene, screen and actor files: the engine has a `loader/` |

### A program the user installs

Some engines are a program on the user's PC, and not a package of the game. `find` says how it is called on the `PATH` and where it usually is: `~` is the user's folder, `*` stands for anything, and the last by name
is taken. When it is somewhere else, the user says where in Settings › Project, once for every game. The commands `run`, `build`, `sheet` and `write` find it in `DAICHI_ENGINE_PROGRAM`.

Daichi never downloads or installs one. When it isn't there, the page's program prints `[daichi] missing: <what, in words>` and ends: the app says so, with one button that opens `page`, the engine's own.
Any other reason why no page can come goes in a last line `[daichi] <why, in words>`: the app shows that sentence.

## `code.json`

How this engine's games make things in code, for engines whose objects are made by JavaScript calls. How it is written: [sections/bring-engine-code-json.md](../sections/bring-engine-code-json.md), which agents get too.

## `link/`

`link/index.ts` calls `join`, finds the running game its engine's own way, and hands Daichi a few functions that look into it:

```ts
import { join } from "@daichi/kit";

const daichi = join({ id: "canvas", version: "1" });
daichi.ready({
  canvas: () => game.canvas,
  game,
  tree: () => game.things.map((t) => ({ id: t.id, name: t.name })),
  rects: () => Object.fromEntries(game.things.map((t) => [t.id, t.box])),
});
```

**[`kit/src/hooks.ts`](../kit/src/hooks.ts) is the contract, and the only file to read before writing one.** Every hook is optional; one that is left out is something Daichi doesn't offer.

What the kit does for every engine, so no engine folder does it: joining and joining again, the console and crashes, frames a second; pause, one frame on and slow motion, by holding the page's clock and
its sound; Scenarios, Actions, live numbers and configs; takes, pictures and clips; the open screens of content files; Scene view's clicks, keys and undo steps; finding out what changed.

**The page.** A game on Vite gets the kit and the link from Daichi's plugin. Any other gets them from `serve-folder.js` in Daichi's copy of the kit: a small server for a folder with a page, or for one
the engine's own build makes first ([`kit/src/serveFolder.ts`](../kit/src/serveFolder.ts)). There `@daichi/kit` is one file, `kit.js`, and `.ts` files lose their types on the way.
A folder with an `index.html` and no `package.json`, such as a finished web build, is started with it by itself.

**An engine that isn't JavaScript**, or that runs in a worker, answers with promises, does Scenarios and Actions by their file's name (`scenario`, `action`: the files have no `run`) and gets the
numbers through `config`. Tried with Godot's web export: it takes its time from the page, so pause, one frame on and slow motion need no hook. The hooks `pause`, `step` and `speed` are for one that doesn't, like Paper in `tests/engines/own/yard`.

A new engine needs `canvas`, `game`, `tree`, `rects` and `pick` first. `draw` is worth having early: it shows an edit while the game stands still without letting one frame run.

### Values in the Inspector

There is one Inspector, for a thing picked in the running game or in Scene view. A thing from a content file shows what its file says. A thing the game's code made shows what `props` gives: a list of fields, each a `key` and a `value`,
and how to show it when that isn't plain from the value (`kind: "color"`, `unit`, `options`, `min`, `max`, `group`, and `row` for values side by side, such as X, Y and Z in "Position").

A field never says whether it can be changed. Daichi finds that out: it can where `code.json` finds the value written out in the line that made the thing, under the same name as `key`. Then there is a box, and else the value is text with the reason beside it.
The editor asks the same with `host.writable(id)` before it draws a handle, so nothing can be dragged that would jump back.

A thing from **one of the engine's own files** (`scenes`) says so in its `source`: `{ code: "levels/one.level#Lamps/West" }`, the file and its place in it. Of those the engine's side knows itself what can be
changed: a field that can't has `fixed`, the reason in words. When the user changes a value, by typing or by a drag, the game takes it (`set`), the hook `write` says what is to be written, and the command
`write` gets `{ text, place, change }` as JSON and prints the file's new text. It must leave every other letter of the file as it is. The change is one step of undo, and the page doesn't load again for it.

`editor/` is what the hook `editor` gives, `stage.ts` exports `draw` and `version` ([`kit/src/stage.ts`](../kit/src/stage.ts)).

## The guides

Daichi gives agents a skill for each part of a game (`sections/`). Those texts say what Daichi is and what holds in any engine. What this engine does its own way is here, in small files an agent
gets without looking for them:

| File | What goes in it | Where the agent reads it |
|---|---|---|
| `guide.md` | the engine as a whole: how people build well with it, how a game is run and looked at, Daichi's words in this engine (what a Scene, an Actor, a Screen, a Moment is), what goes wrong, what Daichi can't do with it | the skill `daichi-engine`, with the game's own `.daichi/game/guide.md` after it |
| `guide/brief.md` | a few lines that every agent needs before its first change, such as "a level is laid out in code". Keep it very short: it costs words in every session | the brief that jobs making something start with |
| `guide/<name>.md` | how one skill's things are done here, with real code | the skill `daichi-<name>` |

`<name>` is any skill of Daichi's without its `daichi-`. These are the ones where engines differ:

| `guide/` | What goes in it |
|---|---|
| `content.md` | opening the content files in the game and using them: a screen, an actor, a scene, a moment. Which kinds of file this engine has, and what is done in code instead |
| `config.md` | how the code reads a number so that it changes while the game runs; what chance to use so that a take plays the same again |
| `test.md` | a Scenario and an Action that work, what `run` gets, what `settled` waits for |
| `play.md` | how a level is made and shown, and what of it can be moved by hand |
| `ui.md`, `feel.md` | only what differs from the shared text: parts or layers that this engine doesn't draw, what an effect does on an open screen |
| `audio.md` | loading and playing a sound, and joining Daichi's mixer |
| `art.md` | loading a picture, a sheet, a model |
| `animation.md` | putting a character in the game and playing its moves |
| `retention.md` | a bot that plays the game by itself |

**How a part gets into a skill.** Where a shared text has the lines `<!-- engine -->` … `<!-- end -->`, the engine's file takes the place of what is between them; an engine without that file gets the
words that stand there, which are true for any engine. Read them before writing a part: they say what it must answer, and which heading or list it stands in. A text without those lines gets the part
at its end. A part holds only what an agent can't know from the shared text around it, and is Markdown as it is read there: `brief.md` is a few lines of a list.

What is between `<!-- loader -->` and `<!-- end -->` is only for engines with a `loader/`, and between `<!-- no loader -->` and `<!-- end -->` only for those without. `<!-- parts -->` and `<!-- no parts -->` say the same of what `daichi content add <part>` copies in, which an engine with only a `loader/characters.ts` has too. So an agent never
reads about content files that this engine can't open. The top of a `loader/index.ts` shows how it is used in a few lines: the shared text sends agents there.

**All of them are optional**, and `.daichi/engine/` in a game has the same ones. `guide.md` alone is enough to begin with. To see what an agent reads, run `daichi install` in a game and open
`.daichi/local/agents/skills/`.

## Which way imports go

| | may use | never |
|---|---|---|
| `runtime/src` | itself | `runtime/tools`, the kit, an engine |
| `runtime/tools` | `runtime/src` | the kit, an engine |
| `kit` | `runtime/src` | an engine |
| `engines/<id>/loader` | `runtime/src` | the kit, the rest of its folder: it is copied into games, and ships |
| `engines/<id>/link`, `editor`, `stage.ts` | its `loader`, the kit, `runtime/src` | another engine |

Between these folders write the package's name (`@daichi/runtime/content/layout`), inside one a relative path.

## Add one

`daichi link` is the way to see what you write: `daichi link open` opens a hidden copy of a game, joined as the app would, and shows what it says.

1. `engines/<id>/engine.json`, and `code.json` when its objects are made by JavaScript calls.
2. `package.json` and `tsconfig.json` as in `three/`, then `npm install`.
3. `link/index.ts`. Start from the engine that is most like it. Then `loader/`, `editor/` and `stage.ts`, as far as the engine can.
4. A game in `demo/` or `test/`, and `test/<name>.game.ts` that says what to try in it. `npm run test:engines -- <id> --write` keeps its answers.
5. `touch crates/project/build.rs`, so Cargo sees the new folder.
6. `guide.md`, then the parts of `guide/` where this engine differs ([above](#the-guides)).
