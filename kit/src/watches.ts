/** The game's live numbers in Play (doc 18), from Scenarios, the engine's pack and the game's side. */

export type WatchValue = number | string | boolean | null;

export interface WatchOptions {
  /** Written after the number (`px/s`). */
  unit?: string;
}

/** A value as Play shows it: numbers to three decimals, anything that isn't plain as nothing. */
async function plain(read: () => unknown): Promise<WatchValue> {
  let v: unknown;
  try {
    v = await read();
  } catch {
    // What it reads isn't there now (between two levels).
    return null;
  }
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
  return typeof v === "string" || typeof v === "boolean" ? v : null;
}

export class Watches {
  private readonly watches = new Map<string, { read: () => unknown } & WatchOptions>();

  /** Reports a live number. A name used again replaces the one before. */
  add(name: string, read: () => unknown, options: WatchOptions = {}): void {
    this.watches.set(name, { read, ...options });
  }

  async now(): Promise<{ values: Record<string, WatchValue>; units: Record<string, string> }> {
    const list = [...this.watches];
    const values = await Promise.all(list.map(async ([name, w]) => [name, await plain(w.read)]));
    const units = list.flatMap(([name, { unit }]) => (unit ? [[name, unit]] : []));
    return { values: Object.fromEntries(values), units: Object.fromEntries(units) };
  }
}

/** The page's own: whatever joins the game adds to them, before or after it joins. */
export const watches = new Watches();

/** Live numbers for Play, by name: `watch({ score: () => game.score })`. A promise will do too. */
export function watch(numbers: Record<string, () => unknown>): void {
  for (const [name, read] of Object.entries(numbers)) watches.add(name, read);
}
