// Shared by the Scenarios and Actions: the running game, and its live numbers for Daichi.
import type { From, Game } from "../../../src/game";

/** What a Scenario's `run` gets in a Three.js game; `game` is what `src/main.ts` put on the window. */
export interface Running {
  game: Game;
}

/** The part of Daichi's Scenario toolkit used here. */
export interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
  frames(n?: number): Promise<void>;
  step(kind: "start" | "do" | "moment", label: string): void;
}

/** Starts a round at a moment and waits until it stands there, ready for the first steer. */
export async function round(game: Game, daichi: Kit, from: From = {}): Promise<void> {
  game.start(from);
  await atRest(game, daichi);
}

export async function atRest(game: Game, daichi: Kit): Promise<void> {
  await daichi.until(() => game.still, "the lagoon to come to rest");
}

interface Watching {
  watch(id: string, read: () => unknown, options?: { unit?: string }): void;
}

// Live numbers beside the knobs in Play › Configs.
const { __daichi, game } = globalThis as unknown as { __daichi?: Watching; game: Game };
__daichi?.watch("light-left", () => Math.ceil(game.left), { unit: "s" });
__daichi?.watch("aboard", () => game.aboard, { unit: "crystals" });
__daichi?.watch("score", () => game.state().score);
