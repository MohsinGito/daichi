// Shared by the Scenarios and Actions: the running game, and how a course starts at a moment.
import type { Start } from "../../../src/course";
import type { Game } from "../../../src/game";

/** What a Scenario's `run` gets in a Babylon.js game; `game` is what `src/main.ts` put on the window. */
export interface Running {
  game: Game;
}

/** The part of Daichi's Scenario toolkit used here. */
export interface Kit {
  until(check: () => unknown, what?: string): Promise<unknown>;
  step(kind: "start" | "do" | "moment", label: string): void;
  watch(name: string, read: () => unknown, options?: { unit?: string }): void;
}

/** Starts a course at a moment, and waits until the marble lies there, ready for the first push. */
export async function roll(game: Game, daichi: Kit, course: string, start?: Start): Promise<void> {
  // Live numbers, in Play's Inspector under Game state.
  daichi.watch("gems", () => game.state().gems);
  daichi.watch("seconds", () => Math.round(game.state().seconds * 10) / 10, { unit: "s" });
  daichi.watch("falls", () => game.state().falls);
  game.play(course, start);
  await atRest(game, daichi);
}

export async function atRest(game: Game, daichi: Kit): Promise<void> {
  await daichi.until(() => game.still, "the course to come to rest");
}
