import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Wave clear";
export const description = "She pops the last Boarlet of wave 2: slow-mo, banner, coins, then the shop.";

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
export async function run(game: Phaser.Game, mosim: any) {
  mosim.step("start", "Wave 2 · The last Boarlet");
  const a = await startArena(game, {
    wave: 2,
    coins: 90,
    heroX: 600,
    enemies: [{ kind: "boarlet", x: 790, hp: 1 }],
  });
  await mosim.frames(10);
  a.swing();
  await mosim.until(() => a.phase === "clear", "the wave to clear");
  await mosim.settled();
}
