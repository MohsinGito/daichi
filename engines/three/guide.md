# Building with Three.js

Three.js draws; it has no game loop, no scenes to go between, no input, physics or sound mix of its own. The game is your
code, in the parts you choose.

## Daichi's words here

| Daichi | In a Three.js game |
|---|---|
| Scene (Play › Scenes) | none: there are no scene files. A place is laid out in code from actors, with where they stand kept as data |
| Actor | `<id>.actor.json`, built with `content.actor("tree")`: an `Object3D` of simple shapes, a model or a picture |
| Screen | `<id>.screen.json`: HTML over the canvas, not objects in the world |
| Moment | `<id>.feel.json`, played with `content.feel("hit", object)` |
| Config | `content.config("player")`, read at the time of use |
| the game, in a Scenario or an Action | `{ game, renderer, scene, camera }`; your main file says who `game` is |

The code for each is in the skill of its name (`daichi-content`, `daichi-config`, `daichi-test`…).

## A good shape

```
src/main.ts      renderer, content.attach, the frame loop, and the game handed to Daichi while developing
src/game.ts      the rules: state, start(from), state(), what a hit does. Nothing here draws
src/world.ts     the THREE.Scene, the lights, the camera, and the actors in it
src/level.ts     where things stand, as data
src/content/     actors, screens, feel, tuning, audio, kit
```

Two things make the rest easy: `start(from)` can begin at any moment (a Scenario needs it), and the rules move by the time
that `content.update(dt)` gives back, so a hitstop holds the game too.

## What the user can change

Files: an actor's parts (place, size, colour, model), a screen, an effect, the kit, every number in a tuning file. **Not
what code made**: a mesh of your own shows its values in the Inspector, but can't be changed there. So a thing the user will
want to move, resize or recolour is an actor, and a number they will want to try is in a tuning file.

## Run it and look

`daichi run list` shows the game's page and its port. `daichi link open` opens a copy that is yours alone (`--scenario <id>` at
a moment), `daichi link shot` pictures it, and `daichi link eval "<code>"` asks it something: `__daichiHead.game` is
`{ game, renderer, scene, camera }`.

Daichi finds the renderer, scene and camera by itself, in the first frame that is drawn to a canvas in the page.

## What goes wrong

- Name your meshes and groups (`mesh.name = "Water"`): the names are what the user sees in the list of things.
- Move by the frame's own time, not `setTimeout` and not a fixed step per frame: a phone draws 60 or 120 a second.
- A picture for colour needs `texture.colorSpace = SRGBColorSpace`, or it looks washed out.
- On a resize set the renderer's size, the camera's `aspect`, and call `camera.updateProjectionMatrix()`.
- What you take out of the scene stays on the graphics card until you `dispose()` its geometry, material and textures. Many
  of the same thing are cheaper as one `InstancedMesh`.
- A metal or very smooth surface is black with nothing to mirror: give the scene an `environment`, or keep `metalness` low.
- Sound may be silent until the first click or key in a page. That is the browser, not your code.
