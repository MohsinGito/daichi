import type Phaser from "phaser";
import { bossWave, startArena } from "../shared/start";

export const name = "Boss at low health";
export const description = "The Moth Queen is nearly beaten and angry: faster slams.";
export const inputs = {
  health: { type: "number", label: "Boss health %", default: 20 },
};

// biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
export async function run(game: Phaser.Game, daichi: any, { health }: { health: number }) {
  daichi.step("start", "Boss · Last stand");
  const a = await startArena(game, {
    wave: bossWave(),
    coins: 520,
    fork: 3,
    boots: 1,
    bossHp: Math.max(1, health) / 100,
  });
  await daichi.until(() => a.bossState === "hover", "the Moth Queen to arrive");
  await daichi.settled();
}
