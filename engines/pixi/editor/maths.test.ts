import { expect, it } from "vitest";
import { along, angleBetween, between, snapped } from "./maths";

it("splits a way along the axes of a turned and squeezed thing", () => {
  const x = { x: 0, y: 2 };
  const y = { x: -0.5, y: 0 };
  expect(along({ x: -1, y: 4 }, { x, y })).toEqual({ x: 2, y: 2 });
  expect(along({ x: 1, y: 1 }, { x, y: { x: 0, y: 0 } })).toEqual({ x: 0, y: 0 });
});

it("turns the short way round", () => {
  expect(angleBetween({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
  expect(angleBetween({ x: -1, y: 0.1 }, { x: -1, y: -0.1 })).toBeCloseTo(11.42, 1);
});

it("knows what is inside a turned box, whichever way round its corners go", () => {
  const box = [
    { x: 5, y: 0 },
    { x: 10, y: 5 },
    { x: 5, y: 10 },
    { x: 0, y: 5 },
  ];
  expect(between(box, { x: 5, y: 5 })).toBe(true);
  expect(between(box.toReversed(), { x: 5, y: 5 })).toBe(true);
  expect(between(box, { x: 1, y: 1 })).toBe(false);
});

it("snaps to a step, or not at all", () => {
  expect(snapped(0.33, 0.05)).toBe(0.35);
  expect(snapped(17, 0)).toBe(17);
});
