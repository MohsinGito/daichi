import type Phaser from "phaser";
import { arena } from "../../scenarios/shared/start";

export const name = "Spawn boss";
export const description = "The Eclipse Moth Queen sweeps into the arena right now.";
export const inputs = {
  health: { type: "number", label: "Boss health %", default: 100 },
};
export function run(game: Phaser.Game, { health }: { health: number }) {
  arena(game).summonBoss(Math.max(1, health) / 100);
  return "The Moth Queen is here";
}
