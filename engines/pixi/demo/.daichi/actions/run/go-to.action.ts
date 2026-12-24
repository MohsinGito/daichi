import type { Running } from "../../scenarios/shared/woods";

export const name = "Go to a place on the way";
export const description = "Starts there, with the hearts and glowcaps he has now.";
export const inputs = {
  way: { type: "number", label: "How far (%)", default: 90 },
};

export function run({ game }: Running, { way }: { way: number }) {
  const { hearts, caps } = game.run;
  game.start({ way: way / 100, hearts, caps });
  return `At ${way}% of the way`;
}
