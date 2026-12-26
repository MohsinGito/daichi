## Written out, in Three.js

A Three.js game has no object that is "the game", so say who it is. In the game's own main file, once, only while
developing:

```ts
// src/main.ts
if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
```

Then the first argument of `run` is `{ game, renderer, scene, camera }`: `game` is what you put there, the other three are
what the newest frame was drawn with. `settled()` waits a few frames only, since Daichi can't see what a Three.js game moves:
let the game say when it stands still, and wait for that with `until`.

```ts
// .daichi/scenarios/shared/round.ts
import type { From, Game } from "../../../src/game";
import type { Kit } from "./kit";

/** What `run` gets. */
export interface Running {
  game: Game;
}

/** Starts a round at a moment and waits until it stands there. */
export async function round(game: Game, daichi: Kit, from: From = {}) {
  daichi.watch("Time left", () => Math.ceil(game.left), { unit: "s" });
  game.start(from); // the game's own start, which can begin anywhere
  await daichi.until(() => game.still, "the round to stand there");
}
```

```ts
// .daichi/scenarios/gameplay/last-seconds.scenario.ts
import type { Kit } from "../shared/kit";
import { type Running, round } from "../shared/round";

export const name = "The last seconds";
export const inputs = { left: { type: "number", label: "Seconds left", default: 8 } };

export async function run({ game }: Running, daichi: Kit, { left }: { left: number }) {
  daichi.step("start", "Round · The light is almost gone");
  await round(game, daichi, { left });
}

export const events = {
  "drone-hit": {
    name: "A drone hits",
    run: ({ game }: Running) => {
      game.crash();
      return `Hits taken: ${game.state().hits}`;
    },
  },
};

export const chapters = {
  crash: {
    name: "A drone hits the skiff",
    run: async ({ game }: Running, daichi: Kit) => {
      await round(game, daichi, { left: 20 }); // right before it
      game.crash();                            // the moment itself
      await daichi.until(() => game.still, "the hit to be over");
    },
  },
};
```

```ts
// .daichi/actions/round/add-light.action.ts
import type { Running } from "../../scenarios/shared/round";

export const name = "Add light";
export const description = "Gives the round more seconds.";
export const inputs = { seconds: { type: "number", label: "Seconds", default: 15 } };
export function run({ game }: Running, { seconds }: { seconds: number }) {
  game.addLight(seconds);
  return `Light left: ${Math.ceil(game.left)} s`; // shown to the user under the button
}
```

- `daichi.tap(object)` taps the middle of an `Object3D` as the camera sees it, or of an element of the page: a button
  of a screen is `document.querySelector('[data-daichi-layout="shop"] [data-daichi-node$="/Buy"]')` (the screen's id,
  the node's name), or tap its place with `daichi.tap(x, y)`.
- **An effect on its own** stands in an empty place: hide what the scene holds (`scene.children`), and show it again
  where your other Scenarios start the game, as they can run in the same page after it. Play it on an empty
  `Object3D`, a new one each time, where the camera looks: a game that sets its camera every frame would take it back
  from you.
