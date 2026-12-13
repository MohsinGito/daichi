import type Phaser from "phaser";
import { startArena } from "../shared/start";

export const name = "Her last heart";
export const description = "The Cowgirl is down to one heart and a critter lands the hit: her knockout, then Run Over.";

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
type Kit = any;

export async function run(game: Phaser.Game, mosim: Kit) {
  mosim.step("start", "Wave 2 · One heart left");
  const a = await startArena(game, { wave: 2, coins: 140, hearts: 1, heroX: 700, enemies: [{ kind: "boarlet", x: 1900, hp: 999 }] });
  await mosim.frames(20);
  a.hitHero(1);
  await mosim.until(() => a.heroMove === "die", "her knockout to start");
  await mosim.settled();
}
