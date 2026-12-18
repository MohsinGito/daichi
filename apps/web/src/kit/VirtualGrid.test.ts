import { describe, expect, it } from "vitest";
import { gridRows } from "./VirtualGrid";

type It = { id: string; g: string; wide?: boolean };
const group = (i: It) => i.g;
const wide = (i: It) => i.wide === true;
const of = (spec: string): It[] =>
  spec.split(" ").map((s, n) => ({ id: String(n), g: s[0] ?? "", wide: s.endsWith("!") }));

describe("gridRows", () => {
  it("fills rows of the column count", () => {
    expect(gridRows(of("a a a a a"), 2)).toEqual([
      { type: "tiles", from: 0, to: 2 },
      { type: "tiles", from: 2, to: 4 },
      { type: "tiles", from: 4, to: 5 },
    ]);
  });

  it("starts each group with a header and a fresh row", () => {
    expect(gridRows(of("a a a b c c"), 2, group)).toEqual([
      { type: "head", item: 0 },
      { type: "tiles", from: 0, to: 2 },
      { type: "tiles", from: 2, to: 3 },
      { type: "head", item: 3 },
      { type: "tiles", from: 3, to: 4 },
      { type: "head", item: 4 },
      { type: "tiles", from: 4, to: 6 },
    ]);
  });

  it("gives a group that comes back a header again", () => {
    const heads = gridRows(of("a b a"), 3, group).filter((r) => r.type === "head");
    expect(heads).toHaveLength(3);
  });

  it("puts wide items on rows of their own, between tiles", () => {
    expect(gridRows(of("a a a! a"), 4, group, wide)).toEqual([
      { type: "head", item: 0 },
      { type: "tiles", from: 0, to: 2 },
      { type: "wide", item: 2 },
      { type: "tiles", from: 3, to: 4 },
    ]);
  });

  it("has no rows for no items", () => {
    expect(gridRows([], 3, group)).toEqual([]);
  });
});
