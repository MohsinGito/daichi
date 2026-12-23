import type { Yard } from "../../src/yard";

export const name = "Add score";
export const inputs = {
  points: { type: "number", label: "Points", default: 10 },
};

export function run(game: Phaser.Game, { points }: { points: number }) {
  return `Score: ${(game.scene.getScene("yard") as Yard).addScore(points)}`;
}
