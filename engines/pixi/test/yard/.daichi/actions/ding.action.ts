import type { Yard } from "../../src/yard";

export const name = "Ding";
export const description = "Plays the sound and lets the hero jump.";

export function run({ game }: { game: Yard }) {
  game.ding();
  return "Ding";
}
