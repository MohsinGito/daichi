import { describe, expect, it } from "vitest";
import type { Fix } from "@/generated/Fix";
import type { Found } from "@/generated/Found";
import type { SessionStatus } from "@/generated/SessionStatus";
import type { TestCase } from "@/generated/TestCase";
import type { TestRun } from "@/generated/TestRun";
import type { TestSession } from "@/generated/TestSession";
import {
  counts,
  fixKey,
  fixStand,
  foundKey,
  foundStand,
  lanes,
  parseRoute,
  runDay,
  runName,
  runStand,
  sortOf,
  stageOf,
  testKey,
  testStand,
} from "./model";

const test = (id: string, over: Partial<TestCase> = {}): TestCase => ({
  id,
  file: `.daichi/tests/r/tests/${id}.md`,
  title: id,
  goal: "",
  text: "",
  ...over,
});

const found = (id: string, testId: string, over: Partial<Found> = {}): Found => ({
  id,
  file: "",
  title: id,
  test: testId,
  status: "open",
  text: "",
  decided: false,
  ...over,
});

const fix = (id: string, over: Partial<Fix> = {}): Fix => ({
  id,
  file: `.daichi/tests/r/fixes/${id}.md`,
  title: id,
  text: "",
  ...over,
});

const run = (tests: TestCase[], found: Found[] = [], over: Partial<TestRun> = {}): TestRun => ({
  id: "2026-12-17-1",
  title: "Whole game",
  ask: "Whole game",
  tests,
  found,
  fixes: [],
  cost: 0,
  ...over,
});

const session = (status: SessionStatus, started = 1): TestSession => ({
  session: `s${started}`,
  status,
  started,
});

describe("testing model", () => {
  it("reads its routes", () => {
    expect(parseRoute([])).toEqual({ page: "home" });
    expect(parseRoute(["run", "2026-12-17-1"])).toEqual({ page: "run", run: "2026-12-17-1" });
    expect(parseRoute(["run"])).toEqual({ page: "home" });
  });

  it("says where each test stands", () => {
    const tests = [
      test("a"),
      test("b", { play: session("running") }),
      test("c", { play: session("done") }),
      test("d", { play: session("waiting") }),
      test("e", { play: session("failed") }),
      test("f", { play: session("done") }),
    ];
    const r = run(tests, [
      found("d-1", "d"),
      found("d-2", "d"),
      found("f-1", "f", { status: "fixed" }),
    ]);
    const stands = tests.map((t) => testStand(r, t));
    expect(stands.map((s) => s.word)).toEqual([
      "Waiting",
      "Playing",
      "Clean",
      "2 found",
      "Didn't finish",
      "Fixed",
    ]);
    expect(testKey(r, tests[1] as TestCase)).toBe("T-02");
    expect(foundKey(r, r.found[2] as Found)).toBe("P-3");
  });

  it("says where each problem stands", () => {
    const fixes = [fix("01-shop", { session: session("running") }), fix("02-boss")];
    const r = run(
      [test("a")],
      [
        found("1", "a"),
        found("2", "a", { sorted: "bug", fix: "01-shop" }),
        found("3", "a", { sorted: "Bug", fix: "02-boss" }),
        found("4", "a", { sorted: "meant to be" }),
        found("5", "a", { sorted: "couldn't repeat" }),
        found("6", "a", { sorted: "needs you", fix: "02-boss" }),
        found("7", "a", { sorted: "bug", status: "fixed", fix: "01-shop" }),
      ],
      { fixes },
    );
    expect(r.found.map((f) => foundStand(r, f).word)).toEqual([
      "Not sorted",
      "Real bug",
      "Real bug",
      "Meant to be",
      "Couldn't repeat",
      "Needs you",
      "Fixed",
    ]);
    expect(r.found.map((f) => foundStand(r, f).live)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(r.found.map(sortOf)).toEqual([undefined, "bug", "bug", "meant", "repeat", "you", "bug"]);
    expect(fixStand(r, fixes[0] as Fix).word).toBe("Fixing");
    expect(fixStand(r, fixes[1] as Fix).word).toBe("To do");
    expect(fixKey(r, fixes[1] as Fix)).toBe("F-2");
    expect(counts(r)).toMatchObject({
      found: 7,
      open: 6,
      fixed: 1,
      unsorted: 1,
      toFix: 2,
      needYou: 1,
    });
  });

  it("says when a fix is done, still there, or waits for the user", () => {
    const done = fix("d", { session: session("done") });
    const still = fix("s", { session: session("done") });
    const ask = fix("q");
    const r = run(
      [],
      [
        found("1", "a", { sorted: "bug", fix: "d", status: "fixed" }),
        found("2", "a", { sorted: "bug", fix: "s", status: "still there" }),
        found("3", "a", { sorted: "needs you", fix: "q" }),
      ],
      { fixes: [done, still, ask] },
    );
    expect([done, still, ask].map((f) => fixStand(r, f).word)).toEqual([
      "Done",
      "Still there",
      "Waits for you",
    ]);
  });

  it("says where the run stands", () => {
    expect(runStand(run([])).word).toBe("No tests yet");
    expect(runStand(run([], [], { plan: session("running") })).word).toBe("Planning");
    expect(runStand(run([test("a")])).word).toBe("Ready to run");
    const going = run([test("a", { play: session("running") }), test("b")], [], {
      going: { job: "play", parallel: 2, paused: false },
    });
    expect(runStand(going).word).toBe("Playing");
    const played = run([test("a", { play: session("done") })], [found("1", "a")]);
    expect(runStand({ ...played, sort: session("running") }).word).toBe("Planning the fixes");
    const planned = run(
      [test("a", { play: session("done") })],
      [found("1", "a", { sorted: "bug", fix: "f" })],
      { fixes: [fix("f")] },
    );
    expect(runStand(planned).word).toBe("Fix plan ready");
    const all = run(
      [test("a", { play: session("done") })],
      [found("a-1", "a", { status: "fixed" })],
    );
    expect(runStand(all).word).toBe("All fixed");
  });

  it("says which step a run is at", () => {
    expect(stageOf(run([], [], { plan: session("running") }))).toBe("plan");
    expect(stageOf(run([test("a"), test("b", { play: session("done") })]))).toBe("play");
    const played = run([test("a", { play: session("done") })], [found("1", "a")]);
    expect(stageOf(played)).toBe("sort");
    const planned = run(
      [test("a", { play: session("done") })],
      [found("1", "a", { sorted: "bug", fix: "f" })],
      { fixes: [fix("f")] },
    );
    expect(stageOf(planned)).toBe("fix");
    expect(stageOf({ ...planned, sort: session("running") })).toBe("sort");
    const fixed = run(
      [test("a", { play: session("done") })],
      [found("1", "a", { sorted: "bug", status: "fixed" }), found("2", "a", { sorted: "meant" })],
    );
    expect(stageOf(fixed)).toBe("done");
  });

  it("names a run", () => {
    const long =
      "So I want a full test of every stage, every screen and every fight, looking for all bugs";
    const { title: _, ...unnamed } = run([]);
    expect(runName(run([], [], { title: "Full test" }))).toBe("Full test");
    expect(runName({ ...unnamed, ask: "Shop on small phones" })).toBe("Shop on small phones");
    expect(runName({ ...unnamed, ask: long, plan: session("running") })).toBe(undefined);
    expect(runName({ ...unnamed, ask: long })).toBe("New test run");
  });

  it("groups the map by goal, with each problem beside its test", () => {
    const r = run(
      [
        test("a", { goal: "Bugs" }),
        test("b", { goal: "Looks" }),
        test("c", { goal: "Bugs" }),
        test("d"),
      ],
      [found("1", "b"), found("2", "gone")],
    );
    expect(
      lanes(r).map((l) => [l.goal, l.tests.map((t) => t.id), l.found.map((f) => f.id)]),
    ).toEqual([
      ["Bugs", ["a", "c"], []],
      ["Looks", ["b"], ["1"]],
      ["Other", ["d"], ["2"]],
    ]);
  });

  it("names a run's day", () => {
    const now = new Date(2026, 11, 17, 9);
    expect(runDay("2026-12-17-1", now)).toBe("today");
    expect(runDay("2026-12-16-3", now)).toBe("yesterday");
    expect(runDay("2026-12-01-1", now)).not.toBe("");
    expect(runDay("odd", now)).toBe("");
  });
});
