import type Phaser from "phaser";
import { arena, startArena } from "../shared/start";

export const name = "First wave";
export const description = "A fresh run: the first Truffle Boarlets charge in from both sides.";
export const inputs = {
  coins: { type: "number", label: "Coins", default: 0 },
};

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
export async function run(game: Phaser.Game, mosim: any, { coins }: { coins: number }) {
  mosim.step("start", "Wave 1 · The prairie");
  await startArena(game, { wave: 1, coins });
  await mosim.settled();
}

export const events = {
  "spawn-boarlet": {
    name: "Send a Boarlet",
    run: (game: Phaser.Game) => {
      arena(game).spawnEnemy("boarlet");
      return "A Truffle Boarlet charges in";
    },
  },
  "spawn-pangolin": {
    name: "Send a Pangolin",
    run: (game: Phaser.Game) => {
      arena(game).spawnEnemy("pangolin");
      return "A Moss Pangolin rolls in";
    },
  },
};
