# Building with Phaser

## Daichi's words here

| Daichi | In a Phaser game |
|---|---|
| Scene (Play › Scenes) | a place kept as a file, built inside a `Phaser.Scene` with `content.scene(this, "hall")`. A `Phaser.Scene` itself is code: it loads, runs and leaves |
| Actor, Screen, Moment | files too: `content.actor(this, …)`, `content.screen(this, …)`, `content.feel(this, …)`. What they give are real game objects |
| Config | `content.config("player")`, read at the time of use |
| the game, in a Scenario or an Action | the running `Phaser.Game` |

The code for each is in the skill of its name (`daichi-content`, `daichi-config`, `daichi-test`…).

## What the user can change in your code

The user picks a thing in the running game or in Scene view and changes it, and Daichi writes the new value in the line that
made it. That works for a value that stands there as a number or a text, or as a `const` in the same file:

```ts
const dino = this.add.image(640, 288, "dino").setScale(2); // place, picture and size can be changed by hand
this.add.text(width / 2, 40, title);                       // worked out: shown, not changed
```

So write a thing's look and place in the line that makes it, not in a loop or a helper far away; or keep it in a content file.

## Run it and look

`daichi run list` shows the game's page and its port. `daichi link open` opens a copy that is yours alone (`--scenario <id>` at
a moment), `daichi link shot` pictures it, and `daichi link eval "<code>"` asks it something: `__daichiHead.game` is the
`Phaser.Game`, so `__daichiHead.game.scene.getScenes(true).map((s) => s.scene.key)` names the scenes that run.

## What goes wrong

- `game.scene.start("Battle")`, called on the game and not in a scene, leaves the scenes that already run running: a
  Scenario that starts one stops the others first. And it does nothing while that scene is still loading: wait with
  `daichi.until(() => game.scene.isActive("Battle"), "the battle")` first.
- `this.scene.restart()` starts again with the data of the last start, so a round after a Scenario begins with what that
  Scenario gave it. `restart({})` begins clean.
- A scene that starts again is the same object: set its fields in `init` or `create`, not where they are declared.
- What a scene made is gone when it stops. A listener on `this.game.events` or `this.registry.events` isn't: take it off on
  the scene's `shutdown`.
- A hitstop and slow motion hold the scene's tweens, timers and arcade physics. What you move yourself in `update` goes on:
  multiply `delta` by `this.time.timeScale`, and those hold it too. `setTimeout` is held by nothing.
- Sound may be silent until the first click or key in a page. That is the browser, not your code.
- Daichi's 2D characters need Phaser 4.
