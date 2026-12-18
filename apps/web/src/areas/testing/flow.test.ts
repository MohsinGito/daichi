import { describe, expect, it } from "vitest";
import type { Found } from "@/generated/Found";
import type { TestCase } from "@/generated/TestCase";
import type { TestRun } from "@/generated/TestRun";
import { chainOf, flowLayout } from "./flow";

const test = (id: string, goal: string): TestCase => ({ id, file: "", title: id, goal, text: "" });
const found = (id: string, t: string, over: Partial<Found> = {}): Found => ({
  id,
  file: "",
  title: id,
  test: t,
  status: "open",
  text: "",
  decided: false,
  ...over,
});

const run: TestRun = {
  id: "r",
  ask: "",
  tests: [test("a", "Bugs"), test("b", "Looks"), test("c", "Bugs")],
  found: [
    found("1", "a", { sorted: "bug", fix: "f" }),
    found("2", "a", { sorted: "bug", fix: "f" }),
    found("3", "b"),
  ],
  fixes: [{ id: "f", file: "", title: "f", text: "" }],
  cost: 0,
};

describe("testing map", () => {
  const { boxes, links } = flowLayout(run);
  const y = (key: string) => boxes.get(key)?.y ?? Number.NaN;

  it("puts each problem beside its test, and the fixes in order from the top", () => {
    expect(y("test:a")).toBe((y("found:1") + y("found:2")) / 2);
    expect(y("fix:f")).toBe(y("found:1"));
    expect(y("test:c")).toBeGreaterThan(y("found:2"));
    // Goals keep their tests together: c sits with a, above b.
    expect(y("test:b")).toBeGreaterThan(y("test:c"));
  });

  it("lights up a box's whole story", () => {
    expect([...chainOf(links, "found:1")].sort()).toEqual(
      ["fix:f", "found:1", "goal:Bugs", "test:a"].sort(),
    );
    expect(chainOf(links, "found:3").has("fix:f")).toBe(false);
  });

  it("piles a test's many problems into one box until it opens", () => {
    const many = { ...run, found: ["1", "2", "3", "4"].map((id) => found(id, "a", { fix: "f" })) };
    const shut = flowLayout(many);
    expect(shut.piles.get("a")?.length).toBe(4);
    expect(shut.boxes.has("found:1")).toBe(false);
    expect(shut.links.filter((l) => l.to === "fix:f").map((l) => l.from)).toEqual(["pile:a"]);
    const opened = flowLayout(many, new Set(["a"]));
    expect(opened.boxes.has("found:4")).toBe(true);
    expect(opened.folds).toEqual(["a"]);
  });
});
