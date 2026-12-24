import type { Running } from "../../src/Yard";

export const name = "The yard";
export const inputs = {
  score: { type: "number", label: "Score", default: 5 },
};

export async function run(
  pixi: { game: Running },
  daichi: { until(check: () => unknown, what?: string): Promise<unknown> },
  { score }: { score: number },
) {
  pixi.game.hero.x = 480;
  pixi.game.setScore(score);
  await daichi.until(() => pixi.game.score === score, "React to draw the score");
}
