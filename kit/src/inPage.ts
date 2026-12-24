/**
 * What a page that Daichi opens has before the game's own code, whoever serves it: `head.js`, the
 * link of the game's engine, and this game's side of it.
 */
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

/** Daichi's copy in a game is its `.daichi/local/kit/`: the game's folder, from there. */
export const gameOf = (copy: string) => resolve(copy, "../../..");

/** The folder with what Daichi knows of the engine: the game's own pack, else the one in the copy. */
export function packIn(copy: string): string {
  const own = join(gameOf(copy), ".daichi", "engine");
  return existsSync(join(own, "engine.json")) ? own : join(copy, "engine");
}

/** The modules the page loads, in order; none when the engine has no link. */
export function modulesIn(copy: string): string[] {
  const link = join(packIn(copy), "link", "index.ts");
  const game = join(gameOf(copy), ".daichi", "game", "link.ts");
  return existsSync(link) ? [link, game].filter(existsSync) : [];
}
