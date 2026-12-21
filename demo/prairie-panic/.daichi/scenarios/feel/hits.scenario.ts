import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Hits and pops";
export const description = "Pitchfork hits up close: a normal hit, a crit, a pop and the coins flying in.";

// biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
type Kit = any;

async function swingAt(game: Phaser.Game, daichi: Kit, kind: "boarlet" | "pangolin", hp: number, luckyHit = false) {
  const a = await startArena(game, { wave: 1, coins: 0, heroX: 600, luckyHit, enemies: [{ kind, x: 750, hp }] });
  await daichi.frames(6);
  a.swing();
  return a;
}

export async function run(game: Phaser.Game, daichi: Kit) {
  daichi.step("start", "Wave 1 · Face to face");
  const a = await swingAt(game, daichi, "pangolin", 999);
  await daichi.frames(30);
  a.swing();
  await daichi.settled();
}

export const chapters = {
  hit: {
    name: "A normal hit",
    run: async (game: Phaser.Game, daichi: Kit) => {
      await swingAt(game, daichi, "pangolin", 999);
      await daichi.frames(40);
    },
  },
  crit: {
    name: "A critical hit",
    run: async (game: Phaser.Game, daichi: Kit) => {
      await swingAt(game, daichi, "pangolin", 999, true);
      await daichi.frames(50);
    },
  },
  "enemy-defeat": {
    name: "A Boarlet pops",
    run: async (game: Phaser.Game, daichi: Kit) => {
      const a = await swingAt(game, daichi, "boarlet", 1);
      await daichi.until(() => a.phase !== "fight", "the Boarlet to pop");
    },
  },
  "coin-pickup": {
    name: "Coins fly to her",
    run: async (game: Phaser.Game, daichi: Kit) => {
      const a = await swingAt(game, daichi, "boarlet", 1);
      await daichi.until(() => a.run.coins > 0, "a coin to reach her");
      await daichi.frames(30);
    },
  },
};
