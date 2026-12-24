import type { Yard } from "../../src/yard";

interface Running {
  game: { yard: Yard };
}

export const name = "The yard";
export const quickJump = true;
export const inputs = {
  score: { type: "number", label: "Score", default: 5 },
};

export function run({ game: { yard } }: Running, _daichi: unknown, { score }: { score: number }) {
  yard.hero.setLocalPosition(2.4, 0.9, 1.8);
  yard.score = 0;
  yard.addScore(score);
}
