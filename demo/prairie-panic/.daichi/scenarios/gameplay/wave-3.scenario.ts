import type Phaser from "phaser";
import { arena, startArena } from "../shared/start";

export const name = "Wave 3";
export const description = "Mid-run: Boarlets and Moss Pangolins together, one fork upgrade bought.";
export const inputs = {
  hearts: { type: "number", label: "Hearts", default: 4 },
  fork: { type: "number", label: "Sharp Fork level", default: 1 },
};

// biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
export async function run(game: Phaser.Game, daichi: any, { hearts, fork }: { hearts: number; fork: number }) {
  daichi.step("start", "Wave 3 · Pangolins join");
  await startArena(game, { wave: 3, coins: 140, hearts, fork });
  await daichi.settled();
}

export const events = {
  "spawn-pangolin": {
    name: "Send a Pangolin",
    run: (game: Phaser.Game) => {
      arena(game).spawnEnemy("pangolin");
      return "A Moss Pangolin rolls in";
    },
  },
};
