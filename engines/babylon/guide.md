# Building with Babylon.js

Babylon.js brings nearly everything: scenes, cameras, light, shadows, animation, particles, GUI, sound, model loading, and
physics with Havok. Your code says what is in a scene and moves it. Written with 9.40; the docs are at
https://doc.babylonjs.com, and the version this game has is in `node_modules/@babylonjs/`: read its `.d.ts` files before guessing.

There is no content loader for Babylon.js, so no scene, actor, screen or effect files: all of that is code. The user can still
move, turn, size and recolour what your code makes, if it is written so (below).

## Daichi's words here

| Daichi | In a Babylon.js game |
|---|---|
| Scene | a function or class that builds one Babylon `Scene`: a level, a place |
| Actor | a function or class that makes a mesh (or loads a model) and moves it |
| Screen | a `Container` with controls of `@babylonjs/gui`, on a full-screen UI |
| Moment | a function that plays an effect and its sound: `sparkle(at)` |
| Config | a tuning file, `import { values } from "./hero.tuning.json"` |
| Scenario, Action | files that get `{ engine, scene, scenes, game }`; your main file says who `game` is |

## A good shape

```
src/main.ts      the engine, the one render loop, and the game handed to Daichi while developing
src/game.ts      where the player is: title, a level, its result. Knows start(from) and state()
src/level.ts     one level being played: its Scene, the rules, update(dt), dispose()
src/levels/      what stands where, one file for each level
src/ui/          one class for each screen
public/          models, sounds, pictures; named from there without a slash in front: "models/bee.glb"
```

```ts
const engine = new Engine(canvas, true, { limitDeviceRatio: 2, adaptToDeviceRatio: true });
Scene.MaxDeltaTime = 50; // a page that was away doesn't leap
const game = new Game(engine, new Input(canvas));
engine.runRenderLoop(() => {
  game.update(Math.min(engine.getDeltaTime() / 1000, 0.05));
  game.level.scene.render();
});
window.addEventListener("resize", () => engine.resize());
if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
```

- One `Engine` for the whole game, one `Scene` for each level. Leaving it is `scene.dispose()`: meshes, lights, textures, effects
  and its UI go with it. A `setTimeout` lives on: count time in `update(dt)` instead.
- Move by `speed * dt`. What moves the same on every frame runs twice as fast on a phone with 120 pictures a second.

## So the user can change it by hand

Daichi writes a changed value into the line that made the thing. That works when the engine's own function is called where the
thing is placed, with plain numbers behind it:

```ts
const bridge = CreateBox("Bridge", { width: 2.6, height: 0.4, depth: 7 }, scene);
bridge.position = new Vector3(0, -0.2, 6.8);
level.wood(bridge); // your own function paints it and gives it a body
```

- Make it, then hand it over: in `soft(new TextBlock("Score"))` it has no name in the code, and nothing can be written behind it.
- `level.addBridge(0, 6.8)` or a loop hides the numbers: such things are shown, and locked. Good for forty trees, not for what the
  user will want to move.
- Also written back: `.position.set(…)`, `.position.x = …`, the same for `rotation` and `scaling`, `new Color3(…)`,
  `Color3.FromHexString("#…")`, a material made in the same function, a GUI control's text, place, size and colours.
- **Name everything** (`"Bridge"`, not `"box1"`): the names are what the user sees in the list.
- Numbers one plays with (speed, jump, how many) go in a tuning file, read where they are used.

## Physics

```ts
import "@babylonjs/core/Physics/joinedPhysicsEngineComponent"; // or the scene has no physics
const havok = await HavokPhysics();                            // once, from @babylonjs/havok
scene.enablePhysics(new Vector3(0, -22, 0), new HavokPlugin(true, havok));
scene.getPhysicsEngine()?.setSubTimeStep(1000 / 120);          // steps of one size: the same on every phone
scene.onBeforePhysicsObservable.add(() => level.step(1 / 120));
new PhysicsAggregate(ball, PhysicsShapeType.SPHERE, { mass: 1, friction: 0.6 }, scene);
```

- In Vite: `optimizeDeps: { exclude: ["@babylonjs/havok"] }`, or its `.wasm` isn't found.
- Turn and place a mesh before it gets its body. To move it later: `body.setTargetTransform(…)` with
  `PhysicsMotionType.ANIMATED` for a lift; for a jump to another place `body.disablePreStep = false` for one step.

## UI, sound, models

- `AdvancedDynamicTexture.CreateFullscreenUI("UI", true, scene)`. Set `useSmallestIdeal`, `idealWidth` and `idealHeight`: sizes then hold
  on every screen. `"180px"` is pixels, a bare `0.5` is half of the parent. Load a font of your own first (`document.fonts.load`).
- A `Container` over the whole screen takes every tap, also where it is empty: `isHitTestVisible = false` on one that only holds
  things. Don't read `control.width` back: it is what it measures now, not what you wrote.
- Sound: `CreateAudioEngineAsync({ disableDefaultUI: true })`, `createSoundAsync(name, file)`. A page is silent before the first
  touch: `play()` the music at once, it then begins by itself. Don't wait for `unlockAsync()`.
- Models: `import "@babylonjs/loaders/glTF/2.0"`, `LoadAssetContainerAsync("models/bee.glb", scene)`, then
  `instantiateModelsToScene((name) => name)` for each copy. After an `await`, look at `scene.isDisposed`.
- Many of the same thing: `mesh.createInstance(name)`. Hide the first with `isVisible = false`; it says how all receive shadows.

## Phones

`touch-action: none` on the canvas, listen to pointer events, and steer from where the thumb goes down. Keep to
`limitDeviceRatio: 2`, one shadow map, and a `GlowLayer` with `mainTextureRatio: 0.5`. A picture held upright is narrow: move the
camera back.

## Look at it

In `.daichi/project.json`, once: `"run": { "client": { "vite": ".", "port": 5291 } }`, `vite` being the folder with the page.

```sh
daichi link open --size 667x375 --scenario <id>    # your own copy at that moment
daichi link shot a                                 # a picture; open the file it names
daichi link key ArrowUp 800                        # play
daichi link things                                 # what is there, with the lines that made it
daichi link eval "__daichiHead.game.game.state()"  # ask the game; plain values only, a mesh is too large to answer with
```

Scene view and a picture hold the time of the page, its CSS too: a canvas that fades in stays invisible there. Let the game look
finished from its first picture.

## What goes wrong

- **"… needs to be imported before"**, or nothing happens: importing from single files keeps a release small, and some parts need an
  import for themselves: `Lights/Shadows/shadowGeneratorSceneComponent`, `Particles/particleSystemComponent`, `Culling/ray`
  (`scene.pick`), `Animations/animatable`, `Meshes/instancedMesh` (`createInstance`).
- **All white or neon**: the lights add up. Keep their `intensity` near 1 together, and colours a little darker than wanted.
- **PBR is black**: it mirrors its surroundings. Give the scene an `environmentTexture`, or use `StandardMaterial`.
- **It turns the wrong way**: angles are in radians, `y` is up, `z` goes into the picture. A thing with a `rotationQuaternion` (each model, each body)
  doesn't listen to `rotation`.
- **An effect's picture is gone after one play**: a particle system that disposes itself takes its texture along. Keep one system and set
  `manualEmitCount`.
- **A value jumps back**: the game sets it on every frame. Change it there.
- **An error in the middle of a round**: something asked a mesh or body that is gone already. Look at `isDisposed` first.
- **A sprite is in the wrong place**: `billboardMode` doesn't go with a parent that is turned. Leave the parent straight.
- **`window.game` is an element**: `<canvas id="game">` makes it so until your main file has run. Name the canvas something else.
- **Two games at once**: the main file was imported again by another address.
- **Daichi sees nothing, and the game isn't on Vite** (webpack, Rollup): it can't look into a bundle. While developing, let your main
  file say `import * as BABYLON from "@babylonjs/core"` and `Object.assign(globalThis, { BABYLON })`. With a script tag nothing is needed.
