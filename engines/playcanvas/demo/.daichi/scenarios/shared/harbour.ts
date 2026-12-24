// Shared by the Scenarios and Actions: the running game, and how loading starts at a moment.
import type { From, Game } from "../../../src/game";

/** What `run` gets: `game` is what `src/main.ts` put on the window, beside PlayCanvas's own `app`. */
export interface Running {
  game: Game;
}

/** The part of Daichi's Scenario toolkit used here. */
export interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
  step(kind: "start" | "do" | "moment", label: string): void;
  watch(name: string, read: () => unknown, options?: { unit?: string }): void;
}

/** A ship lies there with some of its cargo, and stands still under the crane. */
export async function ship(game: Game, daichi: Kit, from: From = {}): Promise<void> {
  daichi.watch("loaded", () => game.loaded, { unit: "pieces" });
  daichi.watch("score", () => game.score);
  daichi.watch("hearts", () => game.hearts);
  game.start(from);
  await daichi.until(() => game.still, "the ship to lie still");
}
