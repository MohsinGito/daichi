import type { Running } from "../../scenarios/shared/woods";

export const name = "Add a heart";
export const description = "Gives him one heart back, up to as many as he starts with.";

export function run({ game }: Running) {
  game.run.addHeart();
  return `Hearts: ${game.run.hearts}`;
}
