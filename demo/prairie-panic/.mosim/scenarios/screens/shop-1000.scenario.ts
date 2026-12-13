import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Shop with 1,000 coins";
export const description = "Between waves with a full wallet: both upgrades are buyable.";
export const inputs = {
  coins: { type: "number", label: "Coins", default: 1000 },
};

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
export async function run(game: Phaser.Game, mosim: any, { coins }: { coins: number }) {
  mosim.step("start", "Shop · After wave 2");
  await startArena(game, { wave: 2, coins, shop: true });
  await mosim.settled();
}
