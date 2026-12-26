import type { Yard } from "../../src/yard";

export const name = "The yard";
export const quickJump = true;
export const inputs = {
  score: { type: "number", label: "Score", default: 5 },
};

const yard = (game: Phaser.Game) => game.scene.getScene("yard") as Yard;

export async function run(
  game: Phaser.Game,
  daichi: { until(check: () => unknown, what?: string): Promise<unknown> },
  { score }: { score: number },
) {
  await daichi.until(() => yard(game)?.hero, "the yard");
  const now = yard(game);
  now.hero.setPosition(480, 280);
  now.score = 0;
  now.addScore(score);
}
