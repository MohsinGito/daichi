import type { Running } from "../../scenarios/shared/harbour";

export const name = "Give a heart";
export const description = "One more mistake may be made.";

export function run({ game }: Running) {
  game.giveHeart();
  return `Hearts: ${game.hearts}`;
}
