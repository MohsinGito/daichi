import type { Running } from "../../scenarios/shared/lagoon";

export const name = "Add light";
export const description = "Gives the round more seconds before it gets dark.";
export const inputs = {
  seconds: { type: "number", label: "Seconds", default: 15 },
};

export function run({ game }: Running, { seconds }: { seconds: number }) {
  game.addLight(seconds);
  return `Light left: ${Math.ceil(game.left)} s`;
}
