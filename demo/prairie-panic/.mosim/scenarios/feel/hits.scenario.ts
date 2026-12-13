import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Hits and pops";
export const description = "Pitchfork hits up close: a normal hit, a crit, a pop and the coins flying in.";

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
type Kit = any;

async function swingAt(game: Phaser.Game, mosim: Kit, kind: "boarlet" | "pangolin", hp: number, luckyHit = false) {
  const a = await startArena(game, { wave: 1, coins: 0, heroX: 600, luckyHit, enemies: [{ kind, x: 750, hp }] });
  await mosim.frames(6);
  a.swing();
  return a;
}

export async function run(game: Phaser.Game, mosim: Kit) {
  mosim.step("start", "Wave 1 · Face to face");
  const a = await swingAt(game, mosim, "pangolin", 999);
  await mosim.frames(30);
  a.swing();
  await mosim.settled();
}

export const chapters = {
  hit: {
    name: "A normal hit",
    run: async (game: Phaser.Game, mosim: Kit) => {
      await swingAt(game, mosim, "pangolin", 999);
      await mosim.frames(40);
    },
  },
  crit: {
    name: "A critical hit",
    run: async (game: Phaser.Game, mosim: Kit) => {
      await swingAt(game, mosim, "pangolin", 999, true);
      await mosim.frames(50);
    },
  },
  "enemy-defeat": {
    name: "A Boarlet pops",
    run: async (game: Phaser.Game, mosim: Kit) => {
      const a = await swingAt(game, mosim, "boarlet", 1);
      await mosim.until(() => a.phase !== "fight", "the Boarlet to pop");
    },
  },
  "coin-pickup": {
    name: "Coins fly to her",
    run: async (game: Phaser.Game, mosim: Kit) => {
      const a = await swingAt(game, mosim, "boarlet", 1);
      await mosim.until(() => a.run.coins > 0, "a coin to reach her");
      await mosim.frames(30);
    },
  },
};
