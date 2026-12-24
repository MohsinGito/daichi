# The engines

One folder for each game engine. Everything Daichi knows about an engine is in its folder; `crates/`, `kit/` and `runtime/` name none.
A game says in `.daichi/project.json` which engine it has (`"engine": "phaser"`). One without a folder here is fine too: the game opens and plays.

## What a folder holds

| Part | What it is |
|---|---|
| `engine.json` | the facts: its name, what says that a game uses it, its unit, what Daichi can do with a running game |
| `code.json` | how its games' code is written: what makes an object, sets a value, loads a picture |
| `link/` | says where things are in the running game: what is on screen and where, what a click means, how to draw it again. `index.ts` is loaded first in the game's page |
| `editor/` | Scene view: handles, dragging, and what a drag writes |
| `stage.ts` | draws one scene, screen or actor in Daichi's own page, without the game |
| `loader/` | becomes the game's own code with `daichi content add`: `index.ts` opens the content files, `characters.ts` plays Daichi's 2D characters |
| `demo/` | a small finished game, to try things on |
| `test/` | the games `npm run test:engines` plays, and what they answered |
| `package.json` | the engine itself as a package, for types and unit tests (`*.test.ts` beside the code) |

A part an engine doesn't have is simply not there: Three.js has no `stage.ts` yet. Which other files a folder has is up to the engine.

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
| `packages`, `files` | how a game shows that it uses this engine: an npm package it needs, or a file it has (`project.godot`, `*.uproject`). Daichi looks for them only while `project.json` names no engine, then writes it there |
| `code` | endings of code files besides TypeScript and JavaScript: `["gd"]` |
| `skip` | folders the engine fills by itself. They aren't read, watched or copied, like `node_modules` and `dist` anywhere |
| `unit` | what a distance is counted in. "units" when left out. The app's grid steps follow it: 4 to 32 for `px`, 0.1 to 1 for anything else |
| `tuning` | where a game's first numbers file goes, from its root. Left out: `tuning/` in its source |
| `run` | for an engine with a page server of its own: how a game's page starts, as in `run.client` of `project.json` |
| `build` | `{ "cmd", "out" }`: how a release is made and the folder it fills. Left out: the `build` script in the game's `package.json` |
| `copies` | `1` when a game can't be open twice at once |
| `can` | what Daichi can do with a running game; the app shows only these (below) |

`can` is a list of these words. Without one its button, tab or list isn't in the app, so write only what works; nothing at all is a game that plays, in an app that shows just that.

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

## `code.json`

For an engine whose objects are made by JavaScript calls. Daichi reads a game's code with it: which line made the thing you drag, where its X
stands there, which pictures, sounds and scenes the code names, and which words the player sees. Each entry is a line of that code, with a name where the value is:

```json
{
  "make": [
    "add.image|sprite(x, y, texture, frame)",
    "add.text(x, y, text, { fontSize, color })",
    "make.*({ x, y, key: texture })",
    "new Image(_, x, y, texture)",
    "add.existing(made)"
  ],
  "set": [".setX(x)", ".setScale(scaleX, scaleY = scaleX)", ".x = x"],
  "chains": true,
  "loads": ["load.image(texture)", "load.pack(_)", "new Scene({ key: scene })"],
  "uses": ["scene.start|launch(scene)"]
}
```

| List | Lines that |
|---|---|
| `make` | make an object |
| `set` | set a value on one: a call, or an assignment |
| `loads` | give a `texture`, `sound` or `scene` its name. Daichi says "no code loads it" only for the kinds named here. A line that names nothing (`load.pack(_)`) loads pictures and sounds the code doesn't list |
| `uses` | use one by its name, besides the lines in `make` and `set` |

`"chains": true` when every call in `set` gives the object back: then Daichi writes `.setAngle(45)` behind the line that makes it, for a value it doesn't set yet.

How a line is written:

- **The name** is the end of the name in the code: `add.image` fits `this.add.image` and `scene.physics.add.image`. `image|sprite` is one of these, `*` any. A dot in front (`.setX`) means on an object.
- **A name in the brackets** says what stands there. It is the name the object's value has in the Inspector (`x`, `scaleX`, `fillColor`). Some mean something to Daichi itself: `x`, `y` and `z`
  (the place), `text` (words the player sees), `texture`, `sound` and `scene`.
- `_` is something else. `scaleY = scaleX`: left out, it is the same as `scaleX`. `{ x, key: texture }`: an object written out there, with these keys, also one in another.
- `made` is an object made before: `add.existing(made)` is about the `new …` in that variable.
- The first line that fits counts, so write the special ones above the general ones. A line with `{ … }` doesn't fit a call with a plain value there, nor the other way round.
- `super(…)` in a class that extends the engine's `Scene`, also by way of the game's own classes, is `new Scene(…)`.

Other engines read the same way. PixiJS: `new Sprite(texture)`, `Sprite.from(texture)`, `new Text({ text, style: { fontSize, fill: color } })`, `addChild(made)`; `.position.set(x, y = x)`, `.scale.set(scaleX, scaleY = scaleX)`,
`.x = x`, `.text = text`; `Assets.load(texture)`. Three.js: `new Mesh(_, _)`, `add(made)`; `.position.set(x, y, z)`, `.position.x = x`, `.scale.setScalar(scaleX, scaleY = scaleX, scaleZ = scaleX)`; `TextureLoader.load(texture)`.
Neither chains, so a value the code doesn't set yet stays as it is.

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

A new engine needs `canvas`, `game`, `tree`, `rects` and `pick` first. `draw` is worth having early: it shows an edit while the game stands still without letting one frame run.

### Values in the Inspector

There is one Inspector, for a thing picked in the running game or in Scene view. A thing from a content file shows what its file says. A thing the game's code made shows what `props` gives: a list of fields, each a `key` and a `value`,
and how to show it when that isn't plain from the value (`kind: "color"`, `unit`, `options`, `min`, `max`, `group`, and `row` for values side by side, such as X, Y and Z in "Position").

A field never says whether it can be changed. Daichi finds that out: it can where `code.json` finds the value written out in the line that made the thing, under the same name as `key`. Then there is a box, and else the value is text with the reason beside it.
The editor asks the same with `host.writable(id)` before it draws a handle, so nothing can be dragged that would jump back.

`editor/` is what the hook `editor` gives, `stage.ts` exports `draw` and `version` ([`kit/src/stage.ts`](../kit/src/stage.ts)).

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

1. `engines/<id>/engine.json`, and `code.json` when its objects are made by JavaScript calls.
2. `package.json` and `tsconfig.json` as in `three/`, then `npm install`.
3. `link/index.ts`. Start from the engine that is most like it. Then `loader/`, `editor/` and `stage.ts`, as far as the engine can.
4. A game in `demo/` or `test/`, and `test/<name>.game.ts` that says what to try in it. `npm run test:engines -- <id> --write` keeps its answers.
5. `touch crates/project/build.rs`, so Cargo sees the new folder.

What the texts in `sections/` still say about Phaser and Three.js goes in phase 9 of [the plan](../docs/plans/engines/refactor.md).
