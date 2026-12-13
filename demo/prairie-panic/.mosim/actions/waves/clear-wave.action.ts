import type Phaser from "phaser";
import { arena } from "../../scenarios/shared/start";

export const name = "Clear the wave";
export const description = "Pops every critter in the arena and skips the rest of the wave.";
export function run(game: Phaser.Game) {
  arena(game).defeatAll();
  return "Wave cleared";
}
