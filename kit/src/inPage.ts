/**
 * What a page that Daichi opens has before the game's own code, whoever serves it: `head.js`, the
 * link of the game's engine, and this game's side of it.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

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

/**
 * Whether Daichi wrote this exact text as a hand edit the running game already applied
 * (`.daichi/local/live-writes.json`: root-relative path → sha256 of the text). `text` is what is in
 * the file, unless somebody has read it already.
 */
export function isLiveWrite(root: string, file: string, text?: string): boolean {
  try {
    const notes = JSON.parse(
      readFileSync(join(root, ".daichi", "local", "live-writes.json"), "utf8"),
    ) as Record<string, string>;
    const rel = relative(root, file).split(sep).join("/");
    const now = text ?? readFileSync(file, "utf8");
    return notes[rel] === createHash("sha256").update(now).digest("hex");
  } catch {
    // No hand edit yet.
    return false;
  }
}
