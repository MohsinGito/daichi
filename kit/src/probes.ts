/**
 * What Daichi can do in a running game (dev only): the situations it can jump to ("Show me"), the
 * actions the user can run, and a few live numbers it shows in Play. The dev link registers them
 * from the game's Scenario and action files.
 */

export interface ScenarioInfo {
  id: string;
  name: string;
}

/** Runs one of the game's actions (Play › Actions) with what the user filled in. */
type ActionRun = (inputs: Record<string, unknown>) => unknown;
/** Runs a scenario with what the user set before it starts (its defaults when absent). */
type ScenarioRun = (inputs?: Record<string, unknown>) => unknown;

export interface WatchOptions {
  unit?: string;
}

export type WatchValue = number | string | boolean | null;

/** Most watch reports per second. */
export const WATCH_HZ = 4;

export class Probes {
  private scenarios = new Map<string, { name: string; run: ScenarioRun }>();
  private watches = new Map<string, { read: () => unknown; unit?: string }>();
  private scenarioListeners = new Set<(scenarios: ScenarioInfo[]) => void>();
  private actions = new Map<string, ActionRun>();

  /** Registers a situation Daichi can jump to. Registering an id again replaces it. */
  scenario(id: string, name: string, run: ScenarioRun): void {
    this.scenarios.set(id, { name, run });
    const list = this.scenarioList();
    for (const fn of this.scenarioListeners) fn(list);
  }

  /** Registers an action Play › Actions can run in this game. Registering an id again replaces it. */
  action(id: string, run: ActionRun): void {
    this.actions.set(id, run);
  }

  /** Runs an action and waits for it: what it returned to show the user, or why it failed. */
  async runAction(
    id: string,
    inputs: Record<string, unknown>,
  ): Promise<{ ok: boolean; message?: string }> {
    const run = this.actions.get(id);
    if (!run) return { ok: false, message: `No action "${id}" in the game.` };
    try {
      const out = await run(inputs);
      return { ok: true, ...(out === undefined || out === null ? {} : { message: String(out) }) };
    } catch (err) {
      console.error(`[daichi] action "${id}" failed`, err);
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Reports a live number (read a few times a second, sent when it changes). */
  watch(id: string, read: () => unknown, options: WatchOptions = {}): void {
    this.watches.set(id, { read, ...(options.unit ? { unit: options.unit } : {}) });
  }

  scenarioList(): ScenarioInfo[] {
    return [...this.scenarios].map(([id, w]) => ({ id, name: w.name }));
  }

  onScenarios(fn: (scenarios: ScenarioInfo[]) => void): () => void {
    this.scenarioListeners.add(fn);
    fn(this.scenarioList());
    return () => this.scenarioListeners.delete(fn);
  }

  /** Runs a scenario with what the user set (its defaults when absent); false when there's no such scenario or it threw. */
  jump(id: string, inputs?: Record<string, unknown>): boolean {
    const w = this.scenarios.get(id);
    if (!w) return false;
    const failed = (err: unknown) => console.error(`[daichi] scenario "${id}" failed`, err);
    try {
      void Promise.resolve(w.run(inputs)).catch(failed);
      return true;
    } catch (err) {
      failed(err);
      return false;
    }
  }

  /** Runs a scenario and waits for a promise it returns; false as with `jump`. */
  async run(id: string, inputs?: Record<string, unknown>): Promise<boolean> {
    const w = this.scenarios.get(id);
    if (!w) return false;
    try {
      await w.run(inputs);
      return true;
    } catch (err) {
      console.error(`[daichi] scenario "${id}" failed`, err);
      return false;
    }
  }

  /** Every watch's current value (numbers rounded to 3 decimals) and unit. */
  readWatches(): { values: Record<string, WatchValue>; units: Record<string, string> } {
    const values: Record<string, WatchValue> = {};
    const units: Record<string, string> = {};
    for (const [id, w] of this.watches) {
      let v: unknown;
      try {
        v = w.read();
      } catch {
        v = null;
      }
      values[id] =
        typeof v === "number"
          ? Number.isFinite(v)
            ? Math.round(v * 1000) / 1000
            : null
          : typeof v === "string" || typeof v === "boolean"
            ? v
            : null;
      if (w.unit) units[id] = w.unit;
    }
    return { values, units };
  }
}
