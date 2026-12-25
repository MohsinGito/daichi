import type { Running } from "../shared/harbour";

export const name = "Title";
export const description = "The first screen, before the first ship.";

export function run({ game }: Running) {
  game.toTitle();
}
