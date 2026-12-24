// Shared by the Scenarios and Actions: the running game, and how a run starts at a moment.
import type { From, Game } from "../../../src/game";

/** What a Scenario's `run` gets in a PixiJS game; `game` is what `src/main.ts` put on the window. */
export interface Running {
  game: Game;
}

/** The part of Daichi's Scenario toolkit used here. */
export interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
  step(kind: "start" | "do" | "moment", label: string): void;
  watch(name: string, read: () => unknown, options?: { unit?: string }): void;
}

/** A run that stands still at a moment: the first press sets him off. */
export async function run(game: Game, daichi: Kit, from: From = {}): Promise<void> {
  // Live numbers, in Play's Inspector under Game state.
  daichi.watch("way", () => Math.floor(game.run.way * 100), { unit: "%" });
  daichi.watch("speed", () => Math.round(game.run.speed), { unit: "px/s" });
  daichi.watch("caps", () => game.run.caps);
  game.start(from);
  await atRest(game, daichi);
}

export async function atRest(game: Game, daichi: Kit): Promise<void> {
  await daichi.until(() => game.still, "the woods to come to rest");
}
