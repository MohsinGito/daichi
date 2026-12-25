/**
 * Split tests (`split-tests.json`): some players get one preset of a tuning file, some another,
 * and what they do shows which is better.
 */
import type { Json, JsonObject } from "../../content/json";
import { obj, str } from "../../content/json";

export interface SplitTest {
  id: string;
  /** The tuning file whose presets are the variants. */
  config: string;
  /** Preset names; `base` is the file's own values. */
  variants: string[];
}

/** The tests that are running, from the file's `tests`. */
export function runningTests(file: Json | undefined): SplitTest[] {
  const tests = (obj(file) as JsonObject | undefined)?.tests;
  if (!Array.isArray(tests)) return [];
  return tests.flatMap((t) => {
    const test = obj(t);
    const id = str(test?.id);
    const config = str(test?.config);
    const variants = Array.isArray(test?.variants)
      ? test.variants.filter((v): v is string => typeof v === "string")
      : [];
    const running = (test?.status ?? "running") === "running";
    return id && config && running && variants.length > 1 ? [{ id, config, variants }] : [];
  });
}

/** This player's variant: the same one every time, and each about as often as the others. */
export function variantFor(player: string, test: SplitTest): string {
  // FNV-1a.
  let hash = 0x811c9dc5;
  for (const c of `${player}:${test.id}`) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  }
  return test.variants[(hash >>> 0) % test.variants.length] as string;
}
