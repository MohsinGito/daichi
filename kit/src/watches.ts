/** The game's live numbers in Play (doc 18), from Scenarios and from the engine. */

export type WatchValue = number | string | boolean | null;

export interface WatchOptions {
  /** Written after the number (`px/s`). */
  unit?: string;
}

/** A value as Play shows it: numbers to three decimals, anything that isn't plain as nothing. */
function plain(read: () => unknown): WatchValue {
  let v: unknown;
  try {
    v = read();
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

  now(): { values: Record<string, WatchValue>; units: Record<string, string> } {
    const values: Record<string, WatchValue> = {};
    const units: Record<string, string> = {};
    for (const [name, { read, unit }] of this.watches) {
      values[name] = plain(read);
      if (unit) units[name] = unit;
    }
    return { values, units };
  }
}
