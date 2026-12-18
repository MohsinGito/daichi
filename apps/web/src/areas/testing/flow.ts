import type { Found } from "@/generated/Found";
import type { TestRun } from "@/generated/TestRun";
import type { Tone } from "@/kit";
import { fixStand, foundStand, lanes, testStand } from "./model";

/** A box on the map: `goal:<goal>`, `test:<id>`, `found:<id>` or `fix:<id>`. */
export interface Placed {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A line from one box's right side to the next one's left. */
export interface Link {
  from: string;
  to: string;
  tone: Tone;
  /** Work on it goes on now (dashes run along it). */
  live: boolean;
  /** Not there yet: a test still to play, a problem not sorted. */
  soft: boolean;
}

/** The map's four columns, left to right. */
export const COLUMN = {
  goal: { x: 0, w: 190 },
  test: { x: 240, w: 270 },
  found: { x: 580, w: 300 },
  fix: { x: 950, w: 290 },
} as const;

export const NODE_H = 60;
const GOAL_H = 44;
/** Each problem's row: a box and the space under it. */
const ROW = 76;
const GOAL_GAP = 24;
/** Room for the column names. */
export const TOP = 40;

export interface FlowLayout {
  boxes: Map<string, Placed>;
  links: Link[];
  /** Tests whose problems show as one box (`pile:<test>`), with those problems. */
  piles: Map<string, Found[]>;
  /** Tests whose pile is open: a `fold:<test>` row under their problems folds it again. */
  folds: string[];
  width: number;
  /** Where the content stops (the next box in a column would go below it). */
  bottom: number;
}

/** More problems than this from one test show as one box, opened by a click. */
export const PILE = 3;
const FOLD_H = 28;

/** A pile's tone: a question for the user first, then not sorted, a bug to fix, all fixed. */
export function pileTone(run: TestRun, found: Found[]): Tone {
  const tones = found.map((f) => foundStand(run, f).tone);
  for (const t of ["warn", "neutral", "bad", "info"] as const) if (tones.includes(t)) return t;
  return "ok";
}

/**
 * The run as a map, left to right: its goals, their tests, the problems each test found and the
 * fixes. A test takes as many rows as it shows problems, so each problem sits beside its test; a
 * test with more than `PILE` shows them as one box until it is in `open`. The fixes run top
 * down in the order they go.
 */
export function flowLayout(run: TestRun, open: ReadonlySet<string> = new Set()): FlowLayout {
  const boxes = new Map<string, Placed>();
  const piles = new Map<string, Found[]>();
  const folds: string[] = [];
  /** The box each problem shows in: its own, or its test's pile. */
  const shownIn = new Map<string, string>();
  const put = (key: string, col: keyof typeof COLUMN, y: number, h = NODE_H) =>
    boxes.set(key, { key, x: COLUMN[col].x, y, w: COLUMN[col].w, h });
  let y = TOP;
  for (const lane of lanes(run)) {
    const top = y;
    for (const t of lane.tests) {
      const found = lane.found.filter((f) => f.test === t.id);
      if (found.length > PILE && !open.has(t.id)) {
        piles.set(t.id, found);
        put(`test:${t.id}`, "test", y);
        put(`pile:${t.id}`, "found", y);
        for (const f of found) shownIn.set(f.id, `pile:${t.id}`);
        y += ROW;
        continue;
      }
      const rows = Math.max(1, found.length);
      put(`test:${t.id}`, "test", y + ((rows - 1) * ROW) / 2);
      for (const [i, f] of found.entries()) {
        put(`found:${f.id}`, "found", y + i * ROW);
        shownIn.set(f.id, `found:${f.id}`);
      }
      y += rows * ROW;
      if (found.length > PILE) {
        folds.push(t.id);
        put(`fold:${t.id}`, "found", y - ROW + NODE_H + 8, FOLD_H);
        y += FOLD_H + 8;
      }
    }
    // Problems whose test is gone still show, under the lane's tests.
    for (const f of lane.found.filter((f) => !lane.tests.some((t) => t.id === f.test))) {
      put(`found:${f.id}`, "found", y);
      shownIn.set(f.id, `found:${f.id}`);
      y += ROW;
    }
    put(`goal:${lane.goal}`, "goal", (top + y - ROW + NODE_H) / 2 - GOAL_H / 2, GOAL_H);
    y += GOAL_GAP;
  }
  // The fix plan reads top down, in the order the fixes go.
  for (const [i, fix] of run.fixes.entries()) put(`fix:${fix.id}`, "fix", TOP + i * ROW);
  const last = TOP + (run.fixes.length - 1) * ROW;

  const links: Link[] = [];
  const goalOf = (goal: string) => goal.trim() || "Other";
  for (const t of run.tests) {
    const s = testStand(run, t);
    const waiting = s.kind === "waiting";
    links.push({
      from: `goal:${goalOf(t.goal)}`,
      to: `test:${t.id}`,
      tone: waiting ? "neutral" : "iris",
      live: s.live,
      soft: waiting,
    });
  }
  for (const [test, found] of piles) {
    const tone = pileTone(run, found);
    links.push({
      from: `test:${test}`,
      to: `pile:${test}`,
      tone,
      live: false,
      soft: tone === "neutral",
    });
  }
  const seen = new Set<string>();
  for (const f of run.found) {
    const at = shownIn.get(f.id) ?? `found:${f.id}`;
    if (at.startsWith("found:")) {
      const s = foundStand(run, f);
      links.push({
        from: `test:${f.test}`,
        to: at,
        tone: s.tone,
        live: false,
        soft: s.tone === "neutral",
      });
    }
    const fix = run.fixes.find((x) => x.id === f.fix);
    if (!fix || seen.has(`${at}>${fix.id}`)) continue;
    seen.add(`${at}>${fix.id}`);
    const fs = fixStand(run, fix);
    links.push({ from: at, to: `fix:${fix.id}`, tone: fs.tone, live: fs.live, soft: false });
  }
  return {
    boxes,
    links: links.filter((l) => boxes.has(l.from) && boxes.has(l.to)),
    piles,
    folds,
    width: COLUMN.fix.x + COLUMN.fix.w,
    bottom: Math.max(y - GOAL_GAP - (ROW - NODE_H), last + NODE_H, TOP),
  };
}

/** Every box joined to `key`, before it and after it, and `key` itself. */
export function chainOf(links: Link[], key: string): Set<string> {
  const hot = new Set([key]);
  const walk = (k: string, forward: boolean) => {
    for (const l of links) {
      const [a, b] = forward ? [l.from, l.to] : [l.to, l.from];
      if (a === k && !hot.has(b)) {
        hot.add(b);
        walk(b, forward);
      }
    }
  };
  walk(key, true);
  walk(key, false);
  return hot;
}
