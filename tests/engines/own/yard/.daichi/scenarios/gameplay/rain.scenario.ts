import type { ScenarioKit } from "@daichi/kit/toolkit";
import type { Paper } from "../../engine/link";

export const name = "Coins on their way down";
export const run = (paper: Paper, daichi: ScenarioKit) =>
  daichi.until(async () => {
    const { coins } = await paper.ask<{ coins: number }>("state");
    return coins > 0;
  }, "a coin to fall");
