import type { Yard } from "../../src/yard";

export const name = "The yard";
export const quickJump = true;
export const inputs = {
  score: { type: "number", label: "Score", default: 5 },
};

export async function run({ game }: { game: Yard }, _: unknown, { score }: { score: number }) {
  game.hero.position.set(480, 280);
  game.score = 0;
  game.addScore(score);
}

export const chapters = {
  jump: {
    name: "The hero jumps",
    run: async ({ game }: { game: Yard }, daichi: { settled(): Promise<void> }) => {
      game.ding();
      await daichi.settled();
      if (game.hero.y !== 280) throw new Error(`the jump went on: he is at ${game.hero.y}`);
    },
  },
};
