import type Phaser from "phaser";
import { arena, bossWave, startArena } from "../shared/start";

export const name = "Boss fight, full health";
export const description = "The Eclipse Moth Queen sweeps in at full health.";

// biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
export async function run(game: Phaser.Game, daichi: any) {
  daichi.step("start", "Boss · The Moth Queen arrives");
  const a = await startArena(game, { wave: bossWave(), coins: 300, fork: 2, boots: 1 });
  await daichi.until(() => a.bossState === "hover", "the Moth Queen to arrive");
  await daichi.settled();
}

export const chapters = {
  slam: {
    name: "Her ground slam",
    // biome-ignore lint/suspicious/noExplicitAny: Daichi's toolkit
    run: async (game: Phaser.Game, daichi: any) => {
      const a = await startArena(game, { wave: bossWave(), coins: 300, fork: 2, boots: 1, bossSlamNow: true });
      await daichi.until(() => a.bossState === "recover", "the slam to land");
      await daichi.until(() => a.bossState === "hover", "her to rise again");
    },
  },
};

export const events = {
  slam: {
    name: "Slam now",
    run: (game: Phaser.Game) => {
      arena(game).bossSlam();
      return "The Moth Queen dives";
    },
  },
};
