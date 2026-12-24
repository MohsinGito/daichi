import { type Kit, type Running, roll } from "../shared/roller";

export const name = "Paused";
export async function run({ game }: Running, daichi: Kit) {
  await roll(game, daichi, "garden");
  game.pause();
}
