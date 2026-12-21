/**
 * Starting the arena at any moment of a run (a wave, the boss at low health, the shop), used by
 * the game itself (retry) and by Daichi's Scenarios and Actions.
 */
import type Phaser from "phaser";
import type { ArenaScene } from "./arena";
import type { StartOptions } from "./state";

let booted = false;
let pending: StartOptions | undefined;
const bootWaiters: (() => void)[] = [];
const readyWaiters: ((scene: ArenaScene) => void)[] = [];

export function bootFinished(): void {
  booted = true;
  for (const w of bootWaiters.splice(0)) w();
}

export function takePendingStart(): StartOptions | undefined {
  const p = pending;
  pending = undefined;
  return p;
}

/** Called by the arena once a start is on screen. */
export function arenaReady(scene: ArenaScene): void {
  for (const w of readyWaiters.splice(0)) w(scene);
}

function whenBooted(): Promise<void> {
  return booted ? Promise.resolve() : new Promise((r) => bootWaiters.push(r));
}

/** The running arena, if it is up. */
export function arenaOf(game: Phaser.Game): ArenaScene | undefined {
  const scene = game.scene.getScene("arena") as ArenaScene | null;
  return scene && scene.sys.isActive() ? scene : undefined;
}

/** Starts (or restarts) the arena with this run state and resolves once it is on screen. */
export async function startArena(game: Phaser.Game, options: StartOptions = {}): Promise<ArenaScene> {
  const ready = new Promise<ArenaScene>((r) => readyWaiters.push(r));
  if (!booted) {
    // The boot scene starts the arena with these once the characters are loaded.
    pending = options;
    await whenBooted();
    return ready;
  }
  const scene = game.scene.getScene("arena") as ArenaScene;
  if (scene.sys.isActive() || scene.sys.isPaused()) scene.scene.restart(options);
  else if (!scene.sys.isActive()) game.scene.start("arena", options);
  return ready;
}
