/** Points and turns of the handles. */
import type { Point } from "@daichi/kit";

export const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const times = (a: Point, by: number): Point => ({ x: a.x * by, y: a.y * by });

/** `way` as so much along each of two axes, which needn't stand at a right angle. */
export function along(way: Point, { x, y }: { x: Point; y: Point }): Point {
  const size = x.x * y.y - x.y * y.x;
  if (!size) return { x: 0, y: 0 };
  return { x: (way.x * y.y - way.y * y.x) / size, y: (x.x * way.y - x.y * way.x) / size };
}

/** How far it is from one way to another, in degrees, the short way round. */
export function angleBetween(from: Point, to: Point): number {
  const turn = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
  return (turn * 180) / Math.PI;
}

/** Whether a point is in a shape with straight edges that bends one way. */
export function between(corners: readonly Point[], at: Point): boolean {
  const sides = corners.map((corner, i) => {
    const edge = minus(corners[(i + 1) % corners.length] ?? corner, corner);
    const way = minus(at, corner);
    return Math.sign(edge.x * way.y - edge.y * way.x);
  });
  return !(sides.includes(1) && sides.includes(-1));
}

export const round = (value: number): number => Math.round(value * 1000) / 1000 || 0;

/** The nearest whole number of steps; as it is for a step of 0. */
export const snapped = (value: number, step: number): number =>
  step ? round(Math.round(value / step) * step) : value;
