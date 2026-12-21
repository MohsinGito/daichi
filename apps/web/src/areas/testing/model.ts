import type { Fix } from "@/generated/Fix";
import type { Found } from "@/generated/Found";
import type { TestCase } from "@/generated/TestCase";
import type { TestRun } from "@/generated/TestRun";
import type { TestSession } from "@/generated/TestSession";
import type { Tone } from "@/kit";

/** Testing's pages: Home (`#/testing`) and a run (`#/testing/run/<id>`). */
export type TestingRoute = { page: "home" } | { page: "run"; run: string };

export function parseRoute(path: readonly string[]): TestingRoute {
  const [first, run] = path;
  return first === "run" && run ? { page: "run", run } : { page: "home" };
}

export const runPath = (run: string) => ["run", run];

/** A run's folder (`run.md`, `tests/`, `found/`, `fixes/`), project-relative. */
export const runDir = (run: string) => `.daichi/tests/${run}`;

/** The session is working now (it can still change on its own). */
export const isActive = (s: Pick<TestSession, "status"> | undefined) =>
  s?.status === "running" || s?.status === "checking";

/** A play session that ended its turn: finished, or ended with a question. Either way, played. */
export const isPlayed = (t: TestCase) => t.play?.status === "done" || t.play?.status === "waiting";

export const isFixed = (f: Found) => f.status.trim().toLowerCase() === "fixed";

export const foundBy = (run: TestRun, test: TestCase) =>
  run.found.filter((f) => f.test === test.id);

/** Where a test stands: its kind, a few words and their tone. */
export interface Stand {
  kind: "waiting" | "playing" | "paused" | "found" | "clean" | "fixed" | "stopped";
  word: string;
  tone: Tone;
  live: boolean;
}

export function testStand(run: TestRun, test: TestCase): Stand {
  if (isActive(test.play)) return { kind: "playing", word: "Playing", tone: "iris", live: true };
  if (run.going?.paused && run.going.job === "play" && test.play?.status === "stopped")
    return { kind: "paused", word: "Paused", tone: "warn", live: false };
  if (isPlayed(test)) {
    const found = foundBy(run, test);
    if (found.length === 0) return { kind: "clean", word: "Clean", tone: "ok", live: false };
    if (found.every(isFixed)) return { kind: "fixed", word: "Fixed", tone: "ok", live: false };
    return { kind: "found", word: `${found.length} found`, tone: "warn", live: false };
  }
  if (test.play) return { kind: "stopped", word: "Didn't finish", tone: "neutral", live: false };
  return { kind: "waiting", word: "Waiting", tone: "neutral", live: false };
}

/** How a problem is sorted (`sorted:`), loosely: agents write it in their words. */
export type Sort = "bug" | "meant" | "repeat" | "you" | "other";

export function sortOf(f: Found): Sort | undefined {
  const s = f.sorted?.trim().toLowerCase();
  if (!s) return undefined;
  if (s === "bug") return "bug";
  if (s.startsWith("meant")) return "meant";
  if (s.includes("repeat")) return "repeat";
  if (s.includes("you")) return "you";
  return "other";
}

export const SORT_WORD: Record<Sort, string> = {
  bug: "Real bug",
  meant: "Meant to be",
  repeat: "Couldn't repeat",
  you: "Needs you",
  other: "Not a bug",
};

export const SORT_TONE: Record<Sort, Tone> = {
  bug: "bad",
  meant: "info",
  repeat: "neutral",
  you: "warn",
  other: "neutral",
};

/** A bug its fix agent will fix: sorted a bug, not fixed. */
export const toFix = (f: Found) => sortOf(f) === "bug" && !isFixed(f);

/** Where a problem stands: fixed, how it was sorted (live while its fix is made), or not sorted. */
export function foundStand(run: TestRun, f: Found): Omit<Stand, "kind"> {
  if (isFixed(f)) return { word: "Fixed", tone: "ok", live: false };
  const sort = sortOf(f);
  if (!sort) return { word: "Not sorted", tone: "neutral", live: false };
  const fix = run.fixes.find((x) => x.id === f.fix);
  return { word: SORT_WORD[sort], tone: SORT_TONE[sort], live: isActive(fix?.session) };
}

/** A fix's problems (theirs `fix:`). */
export const problemsOf = (run: TestRun, fix: Fix) => run.found.filter((f) => f.fix === fix.id);

export function fixStand(run: TestRun, fix: Fix): Omit<Stand, "kind"> {
  if (isActive(fix.session)) return { word: "Fixing", tone: "iris", live: true };
  if (run.going?.paused && run.going.job === "fix" && fix.session?.status === "stopped")
    return { word: "Paused", tone: "warn", live: false };
  const mine = problemsOf(run, fix);
  const bugs = mine.filter((f) => sortOf(f) === "bug");
  if (bugs.length > 0 && bugs.every(isFixed)) return { word: "Done", tone: "ok", live: false };
  if (fix.session && bugs.some((f) => !isFixed(f)))
    return { word: "Still there", tone: "warn", live: false };
  if (bugs.length === 0 && mine.some((f) => sortOf(f) === "you"))
    return { word: "Waits for you", tone: "warn", live: false };
  return { word: "To do", tone: "neutral", live: false };
}

export interface RunCounts {
  tests: number;
  played: number;
  playing: number;
  found: number;
  /** Found and not fixed (open, or still there). */
  open: number;
  fixed: number;
  /** Not looked at by the sort agent yet. */
  unsorted: number;
  /** Sorted a bug, not fixed. */
  toFix: number;
  /** Waiting for the user's answer. */
  needYou: number;
}

export function counts(run: TestRun): RunCounts {
  const fixed = run.found.filter(isFixed).length;
  const open = run.found.filter((f) => !isFixed(f));
  return {
    tests: run.tests.length,
    played: run.tests.filter(isPlayed).length,
    playing: run.tests.filter((t) => isActive(t.play)).length,
    found: run.found.length,
    open: open.length,
    fixed,
    unsorted: open.filter((f) => !sortOf(f)).length,
    toFix: open.filter(toFix).length,
    needYou: open.filter((f) => sortOf(f) === "you").length,
  };
}

/** Where a whole run stands, for its card and its page. */
export function runStand(run: TestRun): Omit<Stand, "kind"> {
  const c = counts(run);
  if (run.going?.paused) return { word: "Paused", tone: "warn", live: false };
  if (run.going?.job === "fix") return { word: "Fixing", tone: "iris", live: true };
  if (run.going) return { word: "Playing", tone: "iris", live: true };
  if (isActive(run.sort)) return { word: "Planning the fixes", tone: "iris", live: true };
  if (isActive(run.plan)) return { word: "Planning", tone: "iris", live: true };
  if (c.tests === 0) return { word: "No tests yet", tone: "neutral", live: false };
  if (c.played === 0) return { word: "Ready to run", tone: "info", live: false };
  if (c.played < c.tests) return { word: "Paused", tone: "neutral", live: false };
  if (c.found > 0 && c.open === 0) return { word: "All fixed", tone: "ok", live: false };
  if (c.toFix > 0 && run.fixes.length > 0)
    return { word: "Fix plan ready", tone: "info", live: false };
  return { word: "Finished playing", tone: "ok", live: false };
}

/** The steps a run goes through, in order. */
export type Stage = "plan" | "play" | "sort" | "fix" | "done";

/** The step a run is at now. */
export function stageOf(run: TestRun): Stage {
  const c = counts(run);
  if (isActive(run.plan) || c.tests === 0) return "plan";
  if (run.going?.job === "fix") return "fix";
  if (isActive(run.sort)) return "sort";
  if (run.going || c.played < c.tests) return "play";
  if (c.unsorted > 0) return "sort";
  if (c.toFix > 0) return "fix";
  return "done";
}

/** A test's ticket key (`T-01`), in play order. */
export const testKey = (run: TestRun, test: TestCase) =>
  `T-${String(run.tests.indexOf(test) + 1).padStart(2, "0")}`;

/** A problem's ticket key (`P-3`), in the order they were found. */
export const foundKey = (run: TestRun, f: Found) => `P-${run.found.indexOf(f) + 1}`;

/** A fix's ticket key (`F-2`), in the order they go. */
export const fixKey = (run: TestRun, fix: Fix) => `F-${run.fixes.indexOf(fix) + 1}`;

/**
 * The run's name: the plan agent's, else what the user asked when that is short. Undefined while
 * the plan agent is still naming it.
 */
export function runName(run: TestRun): string | undefined {
  if (run.title) return run.title;
  const ask = run.ask.trim();
  if (ask && !ask.includes("\n") && ask.length <= 60) return ask;
  return isActive(run.plan) ? undefined : "New test run";
}

/** The map's goals: each with its tests and the problems they found. */
export function lanes(run: TestRun): { goal: string; tests: TestCase[]; found: Found[] }[] {
  const rows = new Map<string, { tests: TestCase[]; found: Found[] }>();
  const row = (goal: string) => {
    const r = rows.get(goal) ?? { tests: [], found: [] };
    rows.set(goal, r);
    return r;
  };
  const goalOf = (t: TestCase | undefined) => t?.goal.trim() || "Other";
  for (const t of run.tests) row(goalOf(t)).tests.push(t);
  for (const f of run.found) row(goalOf(run.tests.find((t) => t.id === f.test))).found.push(f);
  return [...rows].map(([goal, r]) => ({ goal, ...r }));
}

/** A run's day from its id (`2026-12-17-1`): `today`, `yesterday` or `Dec 17`. */
export function runDay(id: string, now = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(id);
  if (!m) return "";
  const day = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return day.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** The most agents that play (or fix) at a time. */
export const MAX_PARALLEL = 10;

const PARALLEL = { play: "daichi.testing.parallel", fix: "daichi.testing.fixParallel" };

/** How many play (or fix) at a time, as the user last set it (1 to 10; until they set it, 2 play and 1 fixes). */
export function savedParallel(job: "play" | "fix"): number {
  const start = job === "play" ? 2 : 1;
  try {
    const n = Number(localStorage.getItem(PARALLEL[job]));
    return n >= 1 && n <= MAX_PARALLEL ? n : start;
  } catch {
    return start;
  }
}

export function saveParallel(job: "play" | "fix", n: number) {
  try {
    localStorage.setItem(PARALLEL[job], String(n));
  } catch {
    // storage unavailable
  }
}
