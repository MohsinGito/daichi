import type Phaser from "phaser";
import { arena } from "../../scenarios/shared/start";

export const name = "Give coins";
export const description = "Adds coins to the Cowgirl's wallet (the shop updates if open).";
export const inputs = {
  amount: { type: "number", label: "Coins", default: 1000 },
};
export function run(game: Phaser.Game, { amount }: { amount: number }) {
  const total = arena(game).giveCoins(amount);
  return `Coins: ${total}`;
}
