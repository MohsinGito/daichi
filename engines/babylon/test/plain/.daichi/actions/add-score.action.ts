import type { Shelf } from "../../src/shelf";

export const name = "Add score";
export const inputs = {
  points: { type: "number", label: "Points", default: 10 },
};

export function run(
  { game: { shelf } }: { game: { shelf: Shelf } },
  { points }: { points: number },
) {
  return `Score: ${shelf.addScore(points)}`;
}
