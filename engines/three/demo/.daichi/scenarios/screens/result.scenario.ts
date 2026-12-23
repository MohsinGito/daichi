import type { Ending, From } from "../../../src/game";
import { atRest, type Kit, type Running, round } from "../shared/lagoon";

export const name = "Round over";
export const description =
  "The result screen after a cleared lagoon, with the ways to lose as chapters.";

async function end({ game }: Running, daichi: Kit, how: Ending, from: From) {
  daichi.step("start", "Result · The round just ended");
  await round(game, daichi, from);
  game.finish(how);
  await atRest(game, daichi);
}

export const run = (running: Running, daichi: Kit) =>
  end(running, daichi, "won", { left: 13, aboard: 12, hits: 1, score: 2900 });

export const chapters = {
  "out-of-light": {
    name: "Out of light",
    run: (running: Running, daichi: Kit) =>
      end(running, daichi, "time", { left: 0, aboard: 9, hits: 1, score: 1700 }),
  },
  sunk: {
    name: "The skiff is sunk",
    run: (running: Running, daichi: Kit) =>
      end(running, daichi, "sunk", { left: 21, aboard: 4, hits: 3, score: 600 }),
  },
};
