import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Puts `probe.gd` in a copy of a game, so the test can read its numbers. */
export function probe(dir: string): void {
  copyFileSync(join(import.meta.dirname, "probe.gd"), join(dir, "probe.gd"));
  const file = join(dir, "project.godot");
  const text = readFileSync(file, "utf8");
  const line = 'Probe="*res://probe.gd"';
  writeFileSync(
    file,
    text.includes("[autoload]")
      ? text.replace("[autoload]\n", `[autoload]\n\n${line}`)
      : `${text}\n[autoload]\n\n${line}\n`,
  );
}

/** The time that has passed in the game. */
export const clock = `godot("ms")`;
