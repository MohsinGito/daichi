import type { Yard } from "../../src/yard";

export const name = "Add score";
export const inputs = {
  points: { type: "number", label: "Points", default: 10 },
};

export function run({ game: { yard } }: { game: { yard: Yard } }, { points }: { points: number }) {
  return `Score: ${yard.addScore(points)}`;
}
