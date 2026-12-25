import type { Shelf } from "../../src/shelf";

interface Running {
  game: { shelf: Shelf };
}

export const name = "The shelf";
export const quickJump = true;
export const inputs = {
  score: { type: "number", label: "Score", default: 5 },
};

export function run({ game: { shelf } }: Running, _daichi: unknown, { score }: { score: number }) {
  shelf.hero.position.x = 2.4;
  shelf.score = 0;
  shelf.addScore(score);
}
