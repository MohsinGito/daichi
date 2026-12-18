import { describe, expect, it } from "vitest";
import { exit, fractions, layers, num, ring, stagger, ticks, wire } from "./layout";

describe("ring", () => {
  it("starts at the top and goes clockwise", () => {
    const [top, right, bottom, left] = ring(4, { x: 100, y: 100 }, 50, 20);
    expect(top?.x).toBeCloseTo(100);
    expect(top?.y).toBeCloseTo(80);
    expect(right?.x).toBeCloseTo(150);
    expect(bottom?.y).toBeCloseTo(120);
    expect(left?.x).toBeCloseTo(50);
  });

  it("puts a lone node in the middle", () => {
    expect(ring(1, { x: 5, y: 6 }, 50, 50)).toEqual([{ x: 5, y: 6 }]);
    expect(ring(0, { x: 5, y: 6 }, 50, 50)).toEqual([]);
  });
});

describe("layers", () => {
  it("lays a chain left to right", () => {
    expect(
      layers(
        ["a", "b", "c"],
        [
          { from: "a", to: "b" },
          { from: "b", to: "c" },
        ],
      ),
    ).toEqual([
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 2, row: 0 },
    ]);
  });

  it("starts a loop from its first node and stacks siblings", () => {
    const grid = layers(
      ["hub", "a", "b", "c"],
      [
        { from: "hub", to: "a" },
        { from: "hub", to: "b" },
        { from: "a", to: "c" },
        { from: "c", to: "hub" },
      ],
    );
    expect(grid).toEqual([
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 1, row: 1 },
      { col: 2, row: 0 },
    ]);
  });

  it("keeps unknown ids, self arrows and lone nodes from breaking it", () => {
    const grid = layers(
      ["a", "b"],
      [
        { from: "a", to: "a" },
        { from: "x", to: "b" },
      ],
    );
    expect(grid).toEqual([
      { col: 0, row: 0 },
      { col: 0, row: 1 },
    ]);
  });
});

describe("stagger", () => {
  it("drops things that would overlap to the next lane", () => {
    expect(stagger([0, 50, 100, 200], 100)).toEqual([0, 1, 0, 0]);
  });

  it("works on any order and on things at the same spot", () => {
    expect(stagger([300, 0, 0, 0], 100)).toEqual([0, 0, 1, 2]);
  });
});

describe("ticks", () => {
  it("covers the range in round steps", () => {
    expect(ticks(0, 4600, 4)).toEqual([0, 2000, 4000, 6000]);
    expect(ticks(0, 1.2, 6)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2]);
  });

  it("survives a flat or broken range", () => {
    expect(ticks(3, 3)).toEqual([3]);
    expect(ticks(Number.NaN, 1)).toEqual([0]);
  });
});

describe("fractions", () => {
  it("measures against the largest", () => {
    expect(fractions([94.6, 3.3, undefined])).toEqual([1, 3.3 / 94.6, 0]);
  });

  it("makes all equal when none is known", () => {
    expect(fractions([undefined, undefined])).toEqual([1, 1]);
  });
});

describe("wires", () => {
  it("leaves an ellipse where the line crosses it", () => {
    const p = exit({ x: 0, y: 0 }, { x: 100, y: 0 }, 30, 10);
    expect(p.x).toBeCloseTo(30);
    expect(exit({ x: 0, y: 0 }, { x: 0, y: 100 }, 30, 10).y).toBeCloseTo(10);
  });

  it("never passes the middle when two nodes are close", () => {
    expect(exit({ x: 0, y: 0 }, { x: 20, y: 0 }, 30, 30).x).toBeCloseTo(10);
  });

  it("ends the line where the arrowhead starts", () => {
    const w = wire({ x: 0, y: 0 }, { x: 100, y: 0 }, 0, 8);
    expect(w.path).toBe("M0 0 Q50 0 92 0");
    expect(w.head).toBe("M100 0 L92 4 L92 -4Z");
    expect(w.mid).toEqual({ x: 50, y: 0 });
  });

  it("bows outward on a clockwise ring", () => {
    // Along the top, going right: outward is up.
    expect(wire({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.2).mid.y).toBeLessThan(0);
  });
});

describe("num", () => {
  it("writes numbers plainly", () => {
    expect(num(12.5)).toBe("12.5");
    expect(num(1800)).toBe("1,800");
    expect(num(0.30000000000000004)).toBe("0.3");
    expect(num(Number.NaN)).toBe("");
  });
});
