## Written out, in PixiJS

PixiJS has no object that is "the game", so say who it is. In the game's own main file, once, only while developing:

```ts
// src/main.ts
if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
```

Then the first argument of `run` is `{ app, stage, renderer, game }`: `game` is what you put there. Daichi starts a Scenario once
something is on the stage. A game that shows a loading screen first isn't ready then: keep the argument whole and wait,
`await daichi.until(() => pixi.game, "the game to load")`.

`settled()` waits until every GSAP tween that has an end is over, and every `AnimatedSprite` that doesn't loop. What your own code
moves it can't see: let the game say when it stands still, and wait for that.

```ts
// .daichi/scenarios/shared/start.ts
import type { From, Game } from "../../../src/game";
import type { Kit } from "./kit";

/** What `run` gets. */
export interface Running {
  game: Game;
}

/** A run that stands still at a moment: the first press sets it off. */
export async function start(game: Game, daichi: Kit, from: From = {}) {
  daichi.watch("Way", () => Math.floor(game.way * 100), { unit: "%" });
  game.start(from); // the game's own start, which can begin anywhere
  await daichi.until(() => game.still, "the run to stand there");
}
```

```ts
// .daichi/scenarios/gameplay/on-the-way.scenario.ts
import type { Kit } from "../shared/kit";
import { type Running, start } from "../shared/start";

export const name = "On the way";
export const inputs = { way: { type: "number", label: "How far (%)", default: 50 } };

export async function run({ game }: Running, daichi: Kit, { way }: { way: number }) {
  daichi.step("start", `Run · ${way}% of the way`);
  await start(game, daichi, { way: way / 100 });
}

export const events = {
  "next-beetle": {
    name: "Bump into the next beetle",
    run: ({ game }: Running) => {
      game.meet("beetle");
      return `Hearts left: ${game.hearts}`;
    },
  },
};

export const chapters = {
  bump: {
    name: "He bumps into a beetle",
    run: async ({ game }: Running, daichi: Kit) => {
      await start(game, daichi, { way: 0.2 }); // right before it
      game.meet("beetle");                     // the moment itself
      await daichi.until(() => game.still, "the bump to be over");
    },
  },
};
```

```ts
// .daichi/actions/run/add-heart.action.ts
import type { Running } from "../../scenarios/shared/start";

export const name = "Add a heart";
export const description = "Gives him one heart back.";
export function run({ game }: Running) {
  game.addHeart();
  return `Hearts: ${game.hearts}`; // shown to the user under the button
}
```

- `daichi.tap(button)` taps the middle of anything on the stage; `daichi.tap(x, y)` a point of the page.
- A run that begins to move at once is another picture each time. Let `start(from)` stand there until the first press, as many games
  do by themselves ("Tap to go on"). That is the game's own waiting, not a pause: things may still breathe.
- To look at a short effect: `daichi link open --scenario <id>`, then `daichi link send '{"type":"timescale","scale":0.1}'`, then the
  Scenario's Event as an action (`'{"type":"action","id":"<scenario>:<event>"}'`), then `daichi link shot`.
- `Math.random` is seeded for you, so a game that takes its chance from it plays the same way again.
- **An effect on its own:** a Scenario that hides the rest (`stage.children`) and plays it on an empty stage; show the rest again
  where your other Scenarios start, as they can run in the same page after it.
