import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Jump and air attack";
export const description = "She jumps over a Pangolin and stabs down at it mid-air, then lands.";

// biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
type Kit = any;

export async function run(game: Phaser.Game, daichi: Kit) {
  daichi.step("start", "Wave 1 · Face to face");
  const a = await startArena(game, { wave: 1, coins: 0, heroX: 560, enemies: [{ kind: "pangolin", x: 700, hp: 999 }] });
  await daichi.frames(6);
  a.jump();
  await daichi.until(() => a.heroAirborne, "her to leave the ground");
  await daichi.frames(5);
  a.swing();
  await daichi.until(() => !a.heroAirborne, "her to land");
  await daichi.settled();
}
