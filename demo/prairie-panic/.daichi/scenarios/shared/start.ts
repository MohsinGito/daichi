// Shared by the Scenarios and Actions: start the arena at a moment through the game's own code.
import type Phaser from "phaser";
import { content } from "../../../src/content-loader";
import { arenaOf, startArena } from "../../../src/game/api";
import type { ArenaScene } from "../../../src/game/arena";

export { arenaOf, startArena };

/** The wave the Moth Queen arrives on (Configs › Waves › Boss wave). */
export function bossWave(): number {
  return (content.config("waves") as { bossWave: number }).bossWave;
}

export function arena(game: Phaser.Game): ArenaScene {
  const a = arenaOf(game);
  if (!a) throw new Error("the arena isn't running yet");
  return a;
}
