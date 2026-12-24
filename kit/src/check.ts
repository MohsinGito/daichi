/**
 * The play check's side in the page (doc 29): Daichi's headless runner opens the game, waits for
 * `__daichiCheck.ready()`, starts a Scenario (seeded, with its take's inputs when it has one), and
 * reads `__daichiCheck.result()`: what happened, to compare with the take's. Daichi's `show` reads
 * `played()` and `frame()` too, while it steps the page's clock.
 */

import type { Numbers } from "./hooks";
import { attempt, type Running } from "./running";
import type { Scenarios } from "./scenarios";
import { happened, type Played, played, replay, seedMath, type Take } from "./take";
import { type ScenarioTrace, TRACE_TAIL_MS, trace } from "./trace";

export interface CheckInput {
  scenario: string;
  /** The take to replay; none: the Scenario runs alone for `ms`. */
  take?: Take;
  ms?: number;
}

export interface CheckResult {
  happened: string[];
  /** The Scenario never registered (no such file in the running game). */
  missing?: boolean;
  /** What it read and played (Daichi links it to its knobs and moments from this). */
  trace?: ScenarioTrace;
}

interface CheckApi {
  ready(): boolean;
  start(input: CheckInput): void;
  result(): CheckResult | null;
  /** What played since `start`, with times on the page's clock. */
  played(): Played[];
  /** What the game shows at this frame. */
  frame(): Numbers | null;
}

/** How long a Scenario without a take runs, after its `run` settles, before the shot. */
const SCENARIO_MS = 3000;
/** Time for the last frame of a take to settle before the shot. */
const SETTLE_MS = 500;

export function installCheck(scenarios: Scenarios, running: Running): void {
  let booted = false;
  let result: CheckResult | null = null;
  void running.up.then(() => requestAnimationFrame(() => (booted = true)));
  const run = async ({ scenario, take, ms }: CheckInput) => {
    await scenarios.loaded;
    if (!scenarios.has(scenario)) {
      result = { happened: [], missing: true };
      return;
    }
    let traced: ScenarioTrace | undefined;
    const off = trace.onTrace((t) => {
      if (t.id === scenario) traced = t;
    });
    await scenarios
      .run(scenario)
      .catch((error) => console.error(`[daichi] scenario "${scenario}" failed`, error));
    if (take) replay(take);
    const length = (take?.ms ?? ms ?? SCENARIO_MS) + SETTLE_MS;
    // Waits (a little) for the trace too: it closes shortly after `run` settles.
    const until = performance.now() + length + TRACE_TAIL_MS + 500;
    const finish = () => {
      if (!traced && performance.now() < until) {
        setTimeout(finish, 100);
        return;
      }
      off();
      result = { happened: happened.list.slice(), ...(traced ? { trace: traced } : {}) };
    };
    setTimeout(finish, length);
  };
  const api: CheckApi = {
    ready: () => booted,
    start(input) {
      result = null;
      const seed = input.take?.seed ?? 1;
      seedMath(seed);
      running.hooks.seed?.(seed);
      happened.reset();
      played.reset();
      void run(input);
    },
    result: () => result,
    played: () => played.list.slice(),
    frame: () => attempt("numbers", () => running.hooks.numbers?.()) ?? null,
  };
  (globalThis as { __daichiCheck?: CheckApi }).__daichiCheck = api;
}
