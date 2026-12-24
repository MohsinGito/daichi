## Written out, in PlayCanvas

Daichi finds the running app by itself. Your own object it can't guess, so the main file hands it over while developing:

```ts
// src/main.ts
if (import.meta.env.DEV) Object.assign(window, { game });
```

Then the first argument of `run` is `{ app, root, game }`: PlayCanvas's `AppBase`, its root entity, and what you put there.
`settled()` waits for assets that load, for animations that change over and for bursts of particles. It can't know when your
own movement ends, so let the game say when it stands still.

```ts
// .daichi/scenarios/shared/harbour.ts
import type { From, Game } from "../../../src/game";

/** What `run` gets. */
export interface Running {
  game: Game;
}

/** The part of Daichi's toolkit used here. */
export interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
  step(kind: "start" | "do" | "moment", label: string): void;
  watch(name: string, read: () => unknown, options?: { unit?: string }): void;
}

/** A ship lies there with some of its cargo, and stands still under the crane. */
export async function ship(game: Game, daichi: Kit, from: From = {}): Promise<void> {
  daichi.watch("loaded", () => game.loaded, { unit: "pieces" });
  game.start(from); // the game's own start, which can begin anywhere
  await daichi.until(() => game.still, "the ship to lie still");
}
```

```ts
// .daichi/scenarios/gameplay/tall-tower.scenario.ts
import { type Kit, type Running, ship } from "../shared/harbour";

export const name = "A tall tower";
export const inputs = { loaded: { type: "number", label: "Pieces aboard", default: 8 } };

export async function run({ game }: Running, daichi: Kit, { loaded }: { loaded: number }) {
  daichi.step("start", `Queen Bee · ${loaded} pieces aboard`);
  await ship(game, daichi, { ship: 2, loaded });
}

export const events = {
  "fall-in": {
    name: "A piece falls in",
    run: ({ game }: Running) => {
      game.dropBeside();
      return `Hearts left: ${game.hearts}`;
    },
  },
};

export const chapters = {
  splash: {
    name: "Into the water",
    run: async ({ game }: Running, daichi: Kit) => {
      await ship(game, daichi, { loaded: 3 }); // right before it
      game.dropBeside();                       // the moment itself
      await daichi.until(() => game.hearts === 2, "the splash");
    },
  },
};
```

```ts
// .daichi/actions/round/give-heart.action.ts
import type { Running } from "../../scenarios/shared/harbour";

export const name = "Give a heart";
export const description = "One more mistake may be made.";
export function run({ game }: Running) {
  game.giveHeart();
  return `Hearts: ${game.hearts}`; // shown to the user under the button
}
```

- **`start(from)` puts everything back**: destroy what the last round made, set the bodies' places with `teleport`, and the camera
  too. Scenarios run one after the other in the same page.
- Bodies that were put down need some frames to come to rest: wait until their `linearVelocity` is near zero, not for a time.
- `daichi.tap(entity)` taps the middle of an entity as the camera sees it, also a button of a screen.
- An effect on its own: hide what the place holds (`root.children`, `enabled = false`), and show it again where your other
  Scenarios start the game.
