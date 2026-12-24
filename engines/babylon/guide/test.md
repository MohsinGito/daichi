## Written out, in Babylon.js

Daichi finds the engine and its scenes by itself. Who the game is, your main file says, once, only while developing:

```ts
// src/main.ts
if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
```

Then the first argument of `run` is `{ engine, scene, scenes, game }`: `game` is what you put there, `scene` the one in front.
Physics settles and models load for a moment: let the game say when it stands still, and wait for that.

```ts
// .daichi/scenarios/shared/roller.ts
import type { Start } from "../../../src/course";
import type { Game } from "../../../src/game";
import type { Kit } from "./kit";

/** What `run` gets. */
export interface Running {
  game: Game;
}

/** Starts a course at a moment, and waits until the marble lies there. */
export async function roll(game: Game, daichi: Kit, course: string, start?: Start) {
  daichi.watch("Falls", () => game.state().falls);
  game.play(course, start); // the game's own start, which can begin anywhere
  await daichi.until(() => game.still, "the course to come to rest");
}
```

```ts
// .daichi/scenarios/courses/garden.scenario.ts
import type { Kit } from "../shared/kit";
import { type Running, roll } from "../shared/roller";

export const name = "Garden Steps";
export const inputs = { seconds: { type: "number", label: "Seconds on the clock", default: 0 } };
export const run = ({ game }: Running, daichi: Kit, { seconds }: { seconds: number }) =>
  roll(game, daichi, "garden", { seconds });

export const chapters = {
  ferry: {
    name: "At the ferry",
    run: ({ game }: Running, daichi: Kit) => roll(game, daichi, "garden", { flag: 1, seconds: 14 }),
  },
};
```

```ts
// .daichi/actions/course/take-gems.action.ts
import type { Running } from "../../scenarios/shared/roller";

export const name = "Take gems";
export const inputs = { amount: { type: "number", label: "How many", default: 3 } };
export function run({ game: { course } }: Running, { amount }: { amount: number }) {
  for (const gem of course.gems.slice(0, amount)) course.take(gem);
  return `Gems: ${course.taken} of ${course.total}`; // shown to the user under the button
}
```

- `daichi.tap(mesh)` taps the middle of a mesh as the camera sees it; a GUI control works the same way.
- `scene.dispose()` of the level before belongs to the game's own start: Scenarios run one after the other in the same page.
