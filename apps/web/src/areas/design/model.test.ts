import { describe, expect, it } from "vitest";
import type { Journey } from "@/generated/Journey";
import type { JourneyCheck } from "@/generated/JourneyCheck";
import type { JourneyStop } from "@/generated/JourneyStop";
import type { JourneyThing } from "@/generated/JourneyThing";
import {
  allChecks,
  offJob,
  parseRoute,
  progress,
  stateWord,
  stopState,
  tenChecks,
  topNumbers,
  waiting,
} from "./model";

const check = (stop: string, id: string, extra: Partial<JourneyCheck> = {}): JourneyCheck => ({
  id,
  key: `${stop}/${id}`,
  ask: `Does ${id} work?`,
  ...extra,
});

const thing = (label: string, state: JourneyThing["state"]): JourneyThing => ({
  label,
  state,
  new: false,
});

const stop = (id: string, extra: Partial<JourneyStop> = {}): JourneyStop => ({
  id,
  title: id,
  numbers: [],
  blocks: [],
  beats: [],
  things: [],
  checks: [],
  built: 0,
  ...extra,
});

const journey = (extra: Partial<Journey> = {}): Journey => ({
  head: { name: "Claws", stats: [] },
  stops: [],
  ten: [],
  counts: { things: 0, built: 0, checks: 0, waiting: 0 },
  loose: [],
  problems: [],
  ...extra,
});

const looked = { mark: "ok" as const, at: 1 };

describe("the game's page", () => {
  const hook = stop("hook", {
    checks: [check("hook", "fast", { minutes: 1, mark: looked }), check("hook", "story")],
  });
  const gardens = stop("gardens", {
    checks: [
      check("gardens", "vault", { minutes: 2 }),
      check("gardens", "siege", { minutes: 2.4 }),
    ],
  });
  const page = journey({
    stops: [hook, gardens],
    ten: ["gardens/siege", "hook/fast"],
    counts: { things: 73, built: 28, checks: 4, waiting: 3 },
  });

  it("finds where Design is from the route", () => {
    expect(parseRoute([])).toEqual({ page: "home" });
    expect(parseRoute(["gardens"])).toEqual({ page: "home", stop: "gardens" });
    expect(parseRoute(["docs"])).toEqual({ page: "docs" });
    expect(parseRoute(["doc", "features", "pets"])).toEqual({ page: "doc", id: "features/pets" });
  });

  it("puts the agent's numbers first, then what is built and what waits", () => {
    const top = topNumbers(
      journey({
        head: {
          name: "Claws",
          stats: ["a", "b", "c", "d"].map((label) => ({ label, value: "1", cite: "" })),
        },
        counts: { things: 73, built: 28, checks: 14, waiting: 1 },
      }),
    );
    expect(top.map((n) => n.label)).toEqual([
      "a",
      "b",
      "c",
      "things built",
      "check waiting for you",
    ]);
    expect(top[3]?.value).toBe("28 of 73");
    expect(top[4]).toMatchObject({ value: "1", tone: "warn" });
    expect(topNumbers(journey()).at(-1)).toEqual({ value: "0", label: "checks waiting for you" });
  });

  it("shows the ten row in the agent's order, and every check in the player's", () => {
    expect(tenChecks(page).map((p) => p.check.key)).toEqual(["gardens/siege", "hook/fast"]);
    expect(tenChecks(page)[0]?.stop.id).toBe("gardens");
    expect(allChecks(page).map((p) => p.check.id)).toEqual(["fast", "story", "vault", "siege"]);
    // A check the page no longer has is left out.
    expect(tenChecks(journey({ stops: [hook], ten: ["hook/gone", "hook/story"] }))).toHaveLength(1);
  });

  it("counts how far the user is through a list", () => {
    expect(progress(tenChecks(page))).toEqual({ done: 1, total: 2, minutes: 3 });
    expect(progress(allChecks(page))).toEqual({ done: 1, total: 4, minutes: 5 });
    expect(waiting(hook)).toBe(1);
    expect(waiting(gardens)).toBe(2);
  });

  it("says how much of a stop is built", () => {
    const built = stop("a", { built: 2, things: [thing("x", "built"), thing("y", "built")] });
    const part = stop("b", { built: 1, things: [thing("x", "built"), thing("y", "building")] });
    const designed = stop("c", { things: [thing("x", "designed")] });
    expect([built, part, designed].map(stopState)).toEqual(["built", "part", "designed"]);
    expect(stateWord(part)).toBe("1 of 2 built");
    expect(stateWord(designed)).toBe("Designed, not built");
  });

  it("hands an agent the check, its links and the user's words", () => {
    const placed = {
      stop: gardens,
      check: check("gardens", "vault", {
        look: "Four rooms, then a grade.",
        play: { id: "daily.vault", found: true },
        doc: { id: "features/daily-dungeon", title: "Daily Vaults" },
      }),
    };
    const job = offJob(placed, "No grade showed");
    expect(job.task).toContain("Does vault work?");
    expect(job.task).toContain("`daily.vault`");
    expect(job.task).toContain("`docs/features/daily-dungeon.md`");
    expect(job.task).toContain("> No grade showed");
  });
});
