import { atRest, type Kit, type Running, roll } from "../shared/roller";

export const name = "Course done";
export const description = "The result with all three stars, and with what is missing for them.";

async function end({ game }: Running, daichi: Kit, seconds: number, gems: number) {
  await roll(game, daichi, "garden", { flag: 1, gems, seconds });
  game.finish();
  await atRest(game, daichi);
}

export const run = (running: Running, daichi: Kit) => end(running, daichi, 21.4, 9);

export const chapters = {
  "gems-missing": {
    name: "Some gems missing",
    run: (running: Running, daichi: Kit) => end(running, daichi, 22.8, 6),
  },
  slow: {
    name: "All gems, but slow",
    run: (running: Running, daichi: Kit) => end(running, daichi, 48.2, 9),
  },
};
