import type Phaser from "phaser";
import { bossWave, startArena } from "../shared/start";

export const name = "Boss at low health";
export const description = "The Moth Queen is nearly beaten and angry: faster slams.";
export const inputs = {
  health: { type: "number", label: "Boss health %", default: 20 },
};

// biome-ignore lint/suspicious/noExplicitAny: Mosim's toolkit
export async function run(game: Phaser.Game, mosim: any, { health }: { health: number }) {
  mosim.step("start", "Boss · Last stand");
  const a = await startArena(game, {
    wave: bossWave(),
    coins: 520,
    fork: 3,
    boots: 1,
    bossHp: Math.max(1, health) / 100,
  });
  await mosim.until(() => a.bossState === "hover", "the Moth Queen to arrive");
  await mosim.settled();
}
