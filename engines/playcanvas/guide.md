# Building with PlayCanvas

A game is a tree of entities (`Entity`). What an entity is and does comes from its components (`camera`, `light`, `render`,
`collision`, `rigidbody`, `sound`, `element`, `script`…) and from scripts, classes of your own that sit on it. The engine has
the loop, input, physics, sound, particles and a user interface of its own.

Daichi works with games written in code: the `playcanvas` package, `@playcanvas/react`, `<pc-app>` pages of
`@playcanvas/web-components`, and script tags.

## Daichi's words here

| Daichi | In a PlayCanvas game |
|---|---|
| Scene (Play › Scenes) | none: there are no scene files. A place is laid out in code, from entities |
| Actor | none either: a function that makes one entity with what belongs on it (`makeShip(app, plan)`) |
| Screen | an entity with a `screen` component and `element`s under it, or HTML over the canvas |
| Moment | a particle system, a small script that moves something, a sound: played by one function of yours |
| Config | `<id>.tuning.json`, imported like any other module |
| the game, in a Scenario or an Action | `{ app, root, game }`: PlayCanvas's own app and its root entity, and the `game` your main file puts on the window |

Daichi has no content loader for PlayCanvas, so `daichi content` has nothing to add here. How each is done is in the skill of
its name (`daichi-play`, `daichi-ui`, `daichi-config`, `daichi-test`…).

## A good shape

```
index.html         one <canvas id="application-canvas">, and src/main.ts as a module
src/main.ts        the graphics device, the app with the systems it uses, the game handed to Daichi while developing
src/game.ts        the rules: start(from), state(), what a hit does
src/harbour.ts     a place: its lights, camera and entities, written out one after the other
src/scripts/       classes that extend Script: what one entity does each frame
src/ui/            one file for each screen
src/tuning/        the numbers one tries out
public/            what is loaded by address: art/, sounds/, models/
```

```ts
const canvas = document.getElementById("application-canvas") as HTMLCanvasElement;
const device = await createGraphicsDevice(canvas, { deviceTypes: ["webgl2"] });
device.maxPixelRatio = Math.min(devicePixelRatio, 2); // a phone with 3 draws more than anybody sees

const options = new AppOptions();
options.graphicsDevice = device;
options.mouse = new Mouse(canvas);
options.touch = new TouchDevice(canvas);
options.keyboard = new Keyboard(window);
options.elementInput = new ElementInput(canvas); // without it no button hears a tap
options.soundManager = new SoundManager();
// One for each kind of component you add: Screen…, Element…, Button…, Sound…, ParticleSystemComponentSystem too, when you use them.
options.componentSystems = [RenderComponentSystem, CameraComponentSystem, LightComponentSystem, ScriptComponentSystem];
options.resourceHandlers = [TextureHandler, AudioHandler, ContainerHandler];

const app = new AppBase(canvas);
app.init(options);
app.setCanvasFillMode(FILLMODE_FILL_WINDOW);
app.setCanvasResolution(RESOLUTION_AUTO);
addEventListener("resize", () => app.resizeCanvas());
await loadAssets(app);
app.start();
const game = new Game(app);
if (import.meta.env.DEV) Object.assign(window, { game });
```

WebGPU works as well (`deviceTypes: ["webgpu", "webgl2"]` takes the first one the player's device has).
`new Application(canvas, options)` has every system and handler from the start: shorter, and a bigger download.

A script says its values as fields, and they show in the Inspector under its name:

```ts
export class Spin extends Script {
  static scriptName = "spin";
  /** Degrees a second. */
  speed = 30;
  update(dt: number) {
    this.entity.rotate(0, this.speed * dt, 0);
  }
}
fan.addComponent("script");
fan.script?.create(Spin, { properties: { speed: 90 } });
```

The engine brings scripts that are ready to use in `playcanvas/scripts/esm/`: camera controls, first and third person
controllers, a sky, water.

## What the user can change by hand

Whatever stands written out where the thing is made. In Scene view the user picks a thing, drags PlayCanvas's own handles or
types in the Inspector, and Daichi writes the new number in your code. So write the values there, not in a table far away
and not worked out:

```ts
const lamp = new Entity("Lamp"); // the name the user sees
lamp.addComponent("light", { type: "omni", color: new Color(1, 0.6, 0.2), range: 5 });
lamp.setLocalPosition(-1, 1, 1);
app.root.addChild(lamp);
```

- It can write: position, rotation, scale; the options in `addComponent`; `entity.light.intensity = 2`; a material's
  colours and numbers; a script's `properties` or `attributes`; a sound slot; a text.
- It can only show: what a loop, a variable or a helper function works out, and what a model file brought.
- **The first call on a new entity says which line is its own.** Let that be in the file of the place: `lawn.setLocalPosition(…)`
  first, then a helper that gives it its look. A helper that makes the entity itself (`box("Wall", 3, 0, 1)`) gives all of them the
  same line, and the user can't move one of them.
- **A click picks the entity whose shape is hit.** A thing one moves is therefore one entity, its pieces the `meshInstances` of its
  `render` (how: `daichi-play`). With a child entity for each piece, a click on a bench takes its backrest.
- Where a thing stands, its size, colour and light are changed there, in the code. What the rules count with goes in a tuning file.
- Entities of `<pc-entity>` and of React's `<Entity>` show, and can be picked and looked at, but not changed by hand.

## Run it and look

`.daichi/project.json` says how the page starts: `"run": { "client": { "vite": ".", "port": 5173 } }`. Not a `cmd` that starts Vite:
Daichi starts it, with its link in the page. Without Vite: `"cmd": "node .daichi/local/kit/serve-folder.js . $PORT"`.

`daichi run list` shows the game's page and its port. `daichi link open` opens a copy that is yours alone (`--scenario <id>` at
a moment), `daichi link shot` pictures it, and `daichi link eval "<code>"` asks it something: `__daichiHead.game` is
`{ app, root, game }`, and `app.root.findByName("Lamp")` finds an entity.

## What goes wrong

- **Nothing shows, and no error.** The component's system isn't in `componentSystems`: `addComponent` then gives `null` and says
  nothing. The same with a file type that has no handler.
- A StandardMaterial shows nothing new until `material.update()`.
- A picture for colour is loaded with `{ srgb: true }` (`new Asset("wall", "texture", { url }, { srgb: true })`), or it looks washed out.
- Paths of files start without a slash (`art/wall.png`): a release runs from any folder.
- Physics is Ammo, a WebAssembly file that must be there **before** the app is made (`WasmModule.setConfig`,
  `WasmModule.getInstance`). Without it bodies stand still.
- A `dynamic` body goes where physics says: `setPosition` on it does nothing for long. Move it with
  `entity.rigidbody.teleport(x, y, z)`. A `kinematic` one follows its entity.
- What you `destroy()` keeps its material and textures. Share materials: one for each look, not one for each entity.
- **"Cannot read properties of undefined" when a Scenario starts:** the game wasn't on the window yet. Load first, then
  build the game and `Object.assign(window, { game })` in one go: Daichi takes the first frame with something in it as the sign that
  the game is there.
- **A click in Scene view finds the wrong thing, or none.** A glow or a pane of glass is hit before what is behind it:
  `meshInstance.pick = false`. A `ShaderMaterial` is never hit, until its fragment shader answers for that too:
  `#ifdef PICK_PASS`, `#include "pickPS"`, and in `main` `gl_FragColor = getPickOutput(); return;`.
- Lines with `ASSERT FAILED` in the console are PlayCanvas's own checks, which only run while developing. They are nearly always right.
- Move by the `dt` of `update(dt)`, not by `setTimeout` or a fixed step: a phone draws 60 or 120 a second. In a script,
  `this.app.on(…)` stays after the entity is gone unless you `off` it on `destroy`.
- Sound may be silent until the first click or key in a page. That is the browser, not your code.

## What Daichi can't do here

- **Projects of PlayCanvas's online editor.** They live on PlayCanvas's servers and need its account, so Daichi doesn't open them.
  A build downloaded there should play (tried with a small one made the same way): things can be picked and read, but there is no
  code to write into.
- Screen, actor, effect and scene files, and Daichi's flat 2D characters: there is no loader for this engine.
- Releases before 2.11 have no handles in Scene view: things are picked, read and typed into there.
