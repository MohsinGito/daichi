# An engine that isn't JavaScript, or makes its own page

For Godot, anything in wasm, an engine in a worker, one that must build or export before there is a page, and one that isn't web at all. First read `SKILL.md`; this is what is different.

**It needs a page**: the engine's own web export if it has a good one, else a page of your pack that shows the running game's picture and hands keys and clicks back.

## The page

A program of your pack calls Daichi's server and gives it the build:

```js
// .daichi/engine/serve.mjs
import { serveFolder } from "../local/kit/serve-folder.js";
serveFolder({
  folder: ".daichi/local/web",       // what it serves; `build` fills it
  port: Number(process.argv[2]),
  build: () => exportTheGame(),      // may give a promise; what it throws is shown in the page
});
```

```json
"run": { "cmd": "node .daichi/engine/serve.mjs $PORT", "port": 5190 },
"build": { "cmd": "node .daichi/engine/release.mjs", "out": "build/web" }
```

That is `engine.json`. In the game's `project.json` the same `run` stands inside `client`: `"run": { "client": { "cmd": …, "port": … } }`.

The server builds before the page opens, and again when a file of the game or the pack changed; it puts the kit and your links in the page's `<head>` and loads the page again when the build is done. Only
pages Daichi opens get them. The `.scenario.ts` and `.action.ts` files aren't in the build, so a new one only loads the page again; code of the engine beside them does build.

- **Export from a copy** of the game in `.daichi/local/…`, with your side of the link added there. The game's own folder never holds anything of yours, and the release is made without it.
- Export to a new folder and swap it when it is done, so a page never gets half an export.
- Take out what makes each export slow (compression, unused platforms). Threads in the browser need special headers: export without them.
- Say what is missing when the engine or its export templates aren't there, in words for somebody who doesn't code: the user reads it in the middle of the page. Look for the engine on the `PATH` and in one environment variable.

## The link

Most hooks may answer with a promise (`scene`, `numbers`, `point` and `seed` can't: `hooks.ts` says which). It has these besides:

| Hook | For |
|---|---|
| `scenario(id, inputs)` | opens the Scenario whose file has no `run`: there when the promise is kept. Throw what went wrong, in words the user can read |
| `action(id, inputs)` | the same for an Action; what it gives is shown |
| `config(id, values)` | the numbers of `<id>.tuning.json`: each file once before anything opens, then after every change |
| `pause(on)`, `step()`, `speed(times)` | **only** when its time isn't the page's. One in wasm mostly takes its time from the page: try pause without them first |

- **Every promise must end.** One the user picked another Scenario over ends quietly; one that fails says why. Daichi waits 40 s on a fresh page. In a running game it waits 8 s, then loads the page again on that Scenario.
- The engine's side and the page's talk through what the engine offers for it. Check that an answer really arrives: often a callback gives nothing back, and you hand over a function or an object to put the answer in.
  When the engine answers a call at once, so can your hook. While the game stands still it gets frames, with no time in them, only to draw and until an Action is done.
- Either side may be up first: each looks whether the other is there, and else waits to be told.
- The engine may count the canvas's own pixels where Daichi counts the page's: another number on a sharp screen.
- Values (`props`) are shown and can't be written back: Daichi reads and writes only TypeScript and JavaScript. Leave `set` out.

## A Scenario in the engine's language

The file says what the user sees, and has no `run`:

```ts
// .daichi/scenarios/gameplay/boss.scenario.ts
export const name = "Boss fight, full health";
export const inputs = { hp: { type: "number", label: "Health", default: 100 } };
```

What it does is a function in the engine's language, in `.daichi/game/`. You get its id, `scenario("boss", { hp: 100 })`, and find the function by it. Say in the guide how: an id may have a `-` (`game-over`), a dot for a chapter
(`boss.rage`) or a colon for an event (`boss:more`). In Godot, for example, with a base script of the pack that has `open`, `until` and `fail`. Godot doesn't see folders that start with a dot, so
your export copies the scripts to one it does see, here `res://daichi/`:

```gdscript
# .daichi/game/scenarios.gd
extends "res://daichi/side.gd"

func boss(inputs: Dictionary) -> void:
	var main := await open()                      # the first scene, fresh
	main.start_level(2, int(inputs.hp))           # the game's own function
	await until(func() -> bool: return main.boss.awake, "the boss to wake")
```

Actions the same way, in `.daichi/game/actions.gd`: the text a function returns is shown.

## Traps

**Godot**
- **A script error ends the function as if it were done**, so a broken Scenario says that it is there. From 4.5 on a class that extends `Logger` (`OS.add_logger`) hears of each error: when one came, the Scenario failed.
- **Numbers**: `var numbers: JSON = preload("res://hero.tuning.json")`, then `numbers.data.values.run.speed` where it is used. Never `const`: Godot writes the numbers of a `const` into the script, and a slider then does nothing,
  without an error. Your `config` puts the new values into that same resource. The export must take `*.json` along.
- `OS.delta_smoothing = false` in your side of it, or slow motion runs too fast.
- It ends with exit code 0 though a script failed. Read what it printed.
- C# games have no web export in Godot 4.
- Slow motion doesn't slow its sound: it is mixed in wasm.

**Any engine**
- Some languages read every JSON number as a float: round where a whole one is needed.
- One process for each open page, or `"copies": 1`, for an engine that is one process.
- **It has its own editor**: the user may have it open with unsaved work. Never close it, never save over it, never rewrite its files behind its back. Opening a project from the command line can rewrite many of them
  for a newer version: use the copy. Keep the small files it writes beside sources (`.meta`, `.uid`, `.import`) with their sources.
- **A window of its own** pops up over what the user is doing. Run the engine without one.
