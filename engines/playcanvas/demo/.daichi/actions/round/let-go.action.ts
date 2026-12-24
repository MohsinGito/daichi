import type { Running } from "../../scenarios/shared/harbour";

export const name = "Let go, perfectly";
export const description = "What hangs on the crane lands right in the middle of the tower.";

export function run({ game }: Running) {
  if (game.phase !== "loading") return "No ship is being loaded now";
  game.dropPerfectly();
  return `Loaded so far: ${game.loaded}`;
}
