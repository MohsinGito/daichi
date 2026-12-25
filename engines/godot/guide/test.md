## Written out, in Godot

Two files with the same name beside each other. The `.ts` has the words, and no `run`:

```ts
// .daichi/scenarios/gameplay/swarm.scenario.ts
export const name = "In the middle of the swarm";
export const quickJump = true;                                  // `open()` below makes the scene new, also in a running game
export const inputs = {
  score: { type: "number", label: "Score", default: 84 },
  creeps: { type: "number", label: "Creeps", default: 9 },
};
export const events = { more: { name: "Send more creeps" } };   // a button while it runs
export const chapters = { close: { name: "A close call" } };    // a moment of its own to jump to
```

The `.gd` does it. An event and a chapter are functions with their names (`going-out` is `going_out`):

```gdscript
# .daichi/scenarios/gameplay/swarm.scenario.gd
extends RefCounted

const Round := preload("../shared/round.gd")


func run(daichi, inputs: Dictionary) -> void:
	daichi.step("start", "A round, a minute in")
	var main := await Round.going(daichi, int(inputs.score))
	for i in int(inputs.creeps):
		main.send_creep()


func more(daichi, _inputs: Dictionary) -> String:
	daichi.tree.current_scene.send_creep()
	return "One more is coming"


func close(daichi, _inputs: Dictionary) -> void:
	var main := await Round.going(daichi, 10)
	main.send_creep().position = main.get_node(^"Player").position + Vector2(60, -200)
```

What several share is a plain script with `static func`s:

```gdscript
# .daichi/scenarios/shared/round.gd
extends Object

static func going(daichi, score: int) -> Main:
	var main: Main = await daichi.open()                 # the game's first scene, new
	await daichi.tap(main.get_node(^"Title/Start"))      # as a player gets there
	await daichi.until(func() -> bool: return main.phase == Main.Phase.PLAYING, "the round to start")
	main.score = score
	return main
```

An Action is the same, with `run` alone, in `.daichi/actions/<group>/`. Don't open a scene in it; what it returns is shown to the user:

```gdscript
# .daichi/actions/round/add-score.action.gd
extends RefCounted


func run(daichi, inputs: Dictionary) -> String:
	var main := daichi.tree.current_scene as Main
	if main == null:
		await daichi.fail("Nobody is playing: press Start first.")
	main.score += int(inputs.amount)
	return "Score: %d" % main.score
```

| `daichi` has | |
|---|---|
| `await open()`, `await open("res://levels/two.tscn")` | the first scene, or that one, new; gives its top node |
| `await until(check, "what", 30.0)` | goes on when the check is true; after so many seconds it fails with "waited … for what" |
| `await frames(10)`, `await settled()` | waits so many frames; until no tween or animation with an end plays |
| `await tap(node_or_place)`, `await drag(from, to, 0.4)` | a tap; a finger that goes from one node or place to another |
| `await hold(&"jump", 0.2)` | an action of the Input Map held down |
| `await fail("why")` | ends it, and the user reads why |
| `step("start", "words")` | names what comes, for the list: `start`, `do`, `moment` |
| `tree` | the running `SceneTree` |

- A Scenario starts from anywhere, also in the middle of a game: begin with `open()`, which also ends a pause and slow motion. Autoloads keep what they
  hold, so set that too.
- Inputs that are numbers come as floats: `int(…)`.
- `await` every helper that waits, or it goes on without you. A type for what an untyped `daichi` gives must be written out.
- `daichi link open` comes back when `run` has ended, and gives up after 40 s. To picture the middle of something short, let `run` stop just
  before it, make it an event, and send that slowed down: `daichi link send '{"type":"timescale","scale":0.1}'`.
- An effect alone in empty space is a chapter that opens a plain scene of its own, `await daichi.open("res://effects/stage.tscn")` (a
  `Node2D` with a `ColorRect` behind), and adds the effect to it, again and again.
- Live numbers are one line each in `.daichi/game/link.ts` (make the folder). A path is `node/node:property` from the root, an autoload by its name:

```ts
import { watch } from "@daichi/kit";
import { count, value } from "../local/kit/engine/link/index";

watch({ Score: () => value("Main:score"), Best: () => value("Save:best"), Creeps: () => count("creeps") });
```
