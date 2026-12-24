# Building with PixiJS

PixiJS draws in 2D and tells you what was pressed. Scenes, rules, sound, physics and moving things over time are your code,
or a pack you add: GSAP for tweens, `@pixi/ui` for buttons and lists, `@pixi/react` to write it in React, `matter-js` for physics.

## Daichi's words here

| Daichi | In a PixiJS game |
|---|---|
| Scene, Screen, Actor | classes of your own that extend `Container`: a place, a popup, a character with its parts. There are no files for them, so Play › Scenes, Screens and Actors aren't there |
| Moment | a function of your code that shakes, flashes or throws sparks (`daichi-feel`) |
| Config | `<id>.tuning.json`, imported: `import { values as hero } from "./tuning/hero.tuning.json"` |
| Character | `characters.make("<id>")`, a `Container` (`daichi-animation`) |
| the game, in a Scenario or an Action | `{ app, stage, renderer, game }`; your main file says who `game` is (`daichi-test`) |

## From an empty folder

`npm init -y`, `npm pkg set type=module`, `npm install pixi.js`, `npm install -D vite typescript @types/node`. Then three files, and Daichi can open it:

- `index.html` with `<script type="module" src="/src/main.ts"></script>`. Its `body` has no margin, and `canvas { display: block; touch-action: none }`.
- `tsconfig.json`: `"module": "ESNext"`, `"moduleResolution": "Bundler"`, `"strict": true`, `"noEmit": true`, `"skipLibCheck": true`, `"types": ["vite/client", "node"]`,
  and `"include": ["src", ".daichi/scenarios", ".daichi/actions"]`, or nothing checks your Scenarios.
- in `.daichi/project.json`: `"run": { "client": { "vite": ".", "port": 5173 } }`. Not a `cmd` that starts Vite: Daichi starts it, with its link in the page.

## A good shape

```
index.html          the page, and what a phone's notch covers
src/main.ts         the Application, loading, sizes, input, the ticker; hands the game to Daichi while developing
src/game.ts         which screen is on; start(from), update(seconds), state()
src/run.ts          the rules, in numbers: nothing here draws
src/level.ts        what stands where, as data
src/view/           containers: the world, the screens, the sparks. They show what the rules say
src/tuning/         the numbers the user turns
public/             pictures and sounds
```

```ts
// src/main.ts
import { Application, Assets } from "pixi.js";
import { Game } from "./game";

const app = new Application();
await app.init({
  resizeTo: window,
  background: "#14183a",
  antialias: true,
  resolution: Math.min(2, window.devicePixelRatio), // sharp on a phone; more than 2 only costs
  autoDensity: true,
});
document.body.append(app.canvas);
await Assets.load(["art/hills.png", "art/rock.png", "art/coin.png"]); // all of them, before a sprite is made

const game = new Game();
app.stage.addChild(game);
const fit = () => game.fit(app.screen.width, app.screen.height);
app.renderer.on("resize", fit);
fit();
app.ticker.add((ticker) => game.update(ticker.deltaMS / 1000));

if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
```

Two things make the rest easy: `start(from)` can begin at any moment (a Scenario needs it), and the rules move by the seconds
`update` is given, in one place, so a hit-stop or a pause holds everything.

## What the user can change

In Scene view and the Inspector the user moves, turns, sizes, colours and retypes any thing whose values **stand as plain
values on the line that makes it**, or in lines that set them right after. Daichi writes the new value there:

```ts
const sign = new Sprite({ label: "Sign", texture, x: 120, y: 300, scale: 0.5 }); // all of it can be changed
const moon = new Sprite({ texture, x: width * 0.7 });                            // x is worked out: shown with a lock
```

- So write a place as a number where it can be one, and make things in a container that is moved and sized as a whole.
- What a function sets again (a layout on every resize, the ticker) jumps back: the user is told so.
- A number that many things share, or that the rules use, belongs in a tuning file.
- Give each thing a `label`: it is what the user reads in the list. Without one it is called by its class, text or picture.
- In `@pixi/react` things are made by React, so Daichi knows no line for them: values are shown, not changed. Use tuning files.

## Run it and look

`daichi run list` shows the game's page and its port. `daichi link open` opens a copy that is yours alone (`--scenario <id>` at a
moment), `daichi link shot` pictures it, `daichi link things` lists what is on the stage with the line that made it, and
`daichi link eval "<code>"` asks it something: `__daichiHead.game` is `{ app, stage, renderer, game }`.

Daichi finds the newest `Application`, or a renderer that draws without one, once something is on its stage.

## What goes wrong

- **Version 8 is not 7.** Options go to `await app.init({ … })`, not to `new Application()`. It is `app.canvas` (not `view`),
  `label` (not `name`), `new Text({ text, style })`, `cacheAsTexture()`, and shapes come before their colour:
  `new Graphics().rect(0, 0, 80, 40).fill("red").stroke({ color: "white", width: 2 })`.
- `Sprite.from("art/hero.png")` works only after `Assets.load("art/hero.png")`; before, it is empty and the console warns.
- Nothing is clicked until it has `eventMode = "static"`. A container is hit only where a child draws: give it a `hitArea`.
- `ticker.deltaTime` counts frames, `ticker.deltaMS` milliseconds. Move by the second.
- Listeners on `window` and functions on the ticker stay after `destroy()`: take them off. `removeChild` alone frees nothing;
  `destroy({ children: true })` does.
- Names a `Container` has already: `effects`, `mask`, `label`, `on`, `off`, `scale`, `children`. A field of yours called so breaks it.
- `Text` is painted anew each time it changes. For a number that runs all the time use `BitmapText`.
- `Graphics` draws on from its last point: `moveTo(…)` before an `arc(…)`, or a stray line leads to it.
- `width` and `height` are the scale in other words: setting one on a container stretches what is in it.
- Thousands of the same thing: `new ParticleContainer({ dynamicProperties: { position: true } })` with
  `addParticle(new Particle({ texture, x, y }))`. The Scene view shows it as one thing, without what is in it.
- Sound may be silent until the first tap or key in a page. That is the browser, not your code.
- Version 7 games work in Daichi too, but not with Daichi's characters: those need 8.
