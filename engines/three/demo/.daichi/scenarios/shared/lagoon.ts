// Shared by the Scenarios and Actions: the running game, and how a round starts at a moment.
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
  watch(name: string, read: () => unknown, options?: { unit?: string }): void;
}

/** Starts a round at a moment and waits until it stands there, ready for the first steer. */
export async function round(game: Game, daichi: Kit, from: From = {}): Promise<void> {
  // Live numbers, in Play's Inspector under Game state.
  daichi.watch("light-left", () => Math.ceil(game.left), { unit: "s" });
  daichi.watch("aboard", () => game.aboard, { unit: "crystals" });
  daichi.watch("score", () => game.state().score);
  game.start(from);
  await atRest(game, daichi);
}

export async function atRest(game: Game, daichi: Kit): Promise<void> {
  await daichi.until(() => game.still, "the lagoon to come to rest");
}
