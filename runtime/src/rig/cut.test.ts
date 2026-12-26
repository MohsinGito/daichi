import { expect, it } from "vitest";
import { cut, parts } from "./cut";
import type { DrawItem } from "./draw";
import { polygonContains } from "./hit";
import { Runs } from "./runs";

/** A square of 10 with its picture over it. */
const square = (more: Partial<DrawItem> = {}): DrawItem => ({
  kind: "draw",
  piece: 0,
  page: "atlas",
  blend: "normal",
  positions: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]),
  uvs: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
  triangles: new Uint16Array([0, 1, 2, 2, 3, 0]),
  color: [1, 1, 1, 1],
  ...more,
});

interface Drawn {
  positions: ArrayLike<number>;
  triangles: ArrayLike<number>;
}
const triangle = ({ positions: p, triangles }: Drawn, t: number) =>
  [0, 1, 2].flatMap((k) => {
    const v = (triangles[t * 3 + k] ?? 0) * 2;
    return [p[v] ?? 0, p[v + 1] ?? 0];
  });
const areaOf = (polygon: ArrayLike<number>) => {
  let twice = 0;
  const n = polygon.length / 2;
  for (let i = 0; i < n; i++) {
    const j = ((i + 1) % n) * 2;
    twice += (polygon[i * 2] ?? 0) * (polygon[j + 1] ?? 0);
    twice -= (polygon[j] ?? 0) * (polygon[i * 2 + 1] ?? 0);
  }
  return Math.abs(twice) / 2;
};
const drawn = (item: Drawn) => {
  let area = 0;
  for (let t = 0; t < item.triangles.length / 3; t++) area += areaOf(triangle(item, t));
  return area;
};

it("keeps what is inside a mask, with its part of the picture", () => {
  const half = cut(square(), parts([5, -5, 20, -5, 20, 20, 5, 20]));
  expect(drawn(half)).toBeCloseTo(50);
  for (let i = 0; i < half.positions.length; i += 2) {
    expect(half.positions[i]).toBeGreaterThanOrEqual(5);
    expect(half.uvs[i]).toBeCloseTo((half.positions[i] ?? 0) / 10);
    expect(half.uvs[i + 1]).toBeCloseTo(1 - (half.positions[i + 1] ?? 0) / 10);
  }
  expect(drawn(cut(square(), parts([20, 20, 30, 20, 30, 30])))).toBe(0);
});

it("cuts along a mask with dents, whichever way round it is drawn", () => {
  // An L, a star and a comb.
  const star = Array.from({ length: 10 }, (_, i) => {
    const [r, a] = [i % 2 ? 1.6 : 4.4, (i * Math.PI) / 5];
    return [5 + r * Math.sin(a), 5 + r * Math.cos(a)];
  }).flat();
  const comb = [1, 1, 9, 1, 9, 8, 7, 8, 7, 3, 6, 3, 6, 8, 4, 8, 4, 3, 3, 3, 3, 8, 1, 8];
  for (const mask of [[1, 1, 9, 1, 9, 4, 4, 4, 4, 9, 1, 9], star, comb]) {
    const back = Array.from({ length: mask.length / 2 }, (_, i) =>
      mask.slice(mask.length - 2 * (i + 1), mask.length - 2 * i),
    ).flat();
    for (const way of [mask, back]) {
      const inner = cut(square(), parts(way));
      expect(drawn(inner)).toBeCloseTo(areaOf(mask), 3);
      for (let t = 0; t < inner.triangles.length / 3; t++) {
        const p = triangle(inner, t);
        if (areaOf(p) < 0.01) continue;
        const [x, y] = [0, 1].map((k) => ((p[k] ?? 0) + (p[k + 2] ?? 0) + (p[k + 4] ?? 0)) / 3);
        expect(polygonContains(mask, x ?? 0, y ?? 0)).toBe(true);
      }
    }
  }
});

/** The first triangle of an item. */
const triangleOf = (item: DrawItem) => ({
  ...item,
  positions: item.positions.slice(0, 6),
  uvs: item.uvs.slice(0, 6),
  triangles: item.triangles.slice(0, 3),
});

it("draws at once what looks the same, in order", () => {
  const runs = new Runs();
  const red = square({ color: [1, 0, 0, 1] });
  const light = square({ blend: "additive" });
  const clip = { kind: "clip", polygon: new Float32Array([0, 0, 5, 0, 5, 10, 0, 10]) } as const;
  const first = runs.of([square(), square(), red, light, clip, light, { kind: "unclip" }]);
  expect(first.map((r) => [r.blend, r.color[1], drawn(r)])).toEqual([
    ["normal", 1, 200],
    ["normal", 0, 100],
    ["additive", 1, 150],
  ]);
  const { positions } = first[0] ?? {};

  // The next frame has less in it: the same lists, and what is too much draws nothing.
  const next = runs.of([square()]);
  expect(next).toHaveLength(1);
  expect(next[0]?.positions).toBe(positions);
  expect(next[0]?.triangles).toHaveLength(12);
  expect(next.map(drawn)).toEqual([100]);

  // A little more than there is room for: room for whole points and triangles.
  const [more] = runs.of([square(), square(), triangleOf(square())]);
  expect(more && drawn(more)).toBe(250);
  expect((more?.positions.length ?? 1) % 2).toBe(0);
  expect((more?.triangles.length ?? 1) % 3).toBe(0);
});
