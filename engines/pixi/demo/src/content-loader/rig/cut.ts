// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Cuts what a mask covers out of a character's triangles, so an engine that draws them needs to know
 * nothing of masks.
 */
import type { DrawItem } from "./draw";

/** Corners one after the other, each `x, y`. */
type Corners = number[];

/** Twice the area; above 0 when the corners run against the clock (y up). */
const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

const corner = (p: Corners, i: number): [number, number] => {
  const at = ((i * 2) % p.length) + (i < 0 ? p.length : 0);
  return [p[at] ?? 0, p[at + 1] ?? 0];
};

/** The polygon's corners against the clock, without the ones that stand on another. */
function tidy(polygon: ArrayLike<number>): Corners {
  const out: Corners = [];
  let area = 0;
  const n = polygon.length / 2;
  for (let i = 0; i < n; i++) {
    const [x = 0, y = 0] = [polygon[i * 2], polygon[i * 2 + 1]];
    const next = ((i + 1) % n) * 2;
    const [nx = 0, ny = 0] = [polygon[next], polygon[next + 1]];
    area += x * ny - nx * y;
    if (x !== nx || y !== ny) out.push(x, y);
  }
  if (area >= 0) return out;
  const turned: Corners = [];
  for (let i = out.length / 2 - 1; i >= 0; i--) turned.push(...corner(out, i));
  return turned;
}

/** A polygon as parts without a dent: itself, or its triangles. */
export function parts(polygon: ArrayLike<number>): Corners[] {
  let left = tidy(polygon);
  const isDent = (i: number) =>
    turn(...corner(left, i - 1), ...corner(left, i), ...corner(left, i + 1)) < 0;
  const count = () => left.length / 2;
  const dented = () => Array.from({ length: count() }, (_, i) => i).some(isDent);
  if (count() < 3) return [];
  if (!dented()) return [left];
  const out: Corners[] = [];
  while (count() > 3) {
    let ear = 0;
    // A corner nothing else reaches into. A line that crosses itself has none left at some point:
    // then any will do.
    for (let i = 0; i < count(); i++) {
      if (isDent(i)) continue;
      const [a, b, c] = [corner(left, i - 1), corner(left, i), corner(left, i + 1)];
      let free = true;
      for (let k = 2; free && k < count() - 1; k++) {
        const p = corner(left, i + k);
        free =
          turn(...a, ...b, ...p) < 0 || turn(...b, ...c, ...p) < 0 || turn(...c, ...a, ...p) < 0;
      }
      if (free) {
        ear = i;
        break;
      }
    }
    out.push([...corner(left, ear - 1), ...corner(left, ear), ...corner(left, ear + 1)]);
    left = left.filter((_, at) => at >> 1 !== ear);
  }
  out.push(left);
  return out;
}

/** Numbers of a point here: x, y, u, v. */
const SIZE = 4;

/** The part of `points` on the inner side of the line from `a` to `b`. */
function side(points: number[], ax: number, ay: number, bx: number, by: number): number[] {
  const out: number[] = [];
  const n = points.length / SIZE;
  for (let i = 0; i < n; i++) {
    const p = points.slice(i * SIZE, i * SIZE + SIZE);
    const at = ((i + 1) % n) * SIZE;
    const q = points.slice(at, at + SIZE);
    const dp = turn(ax, ay, bx, by, p[0] ?? 0, p[1] ?? 0);
    const dq = turn(ax, ay, bx, by, q[0] ?? 0, q[1] ?? 0);
    if (dp >= 0) out.push(...p);
    if (dp >= 0 !== dq >= 0) {
      const t = dp / (dp - dq);
      for (let k = 0; k < SIZE; k++) out.push((p[k] ?? 0) + ((q[k] ?? 0) - (p[k] ?? 0)) * t);
    }
  }
  return out;
}

/** What of `item` is inside a mask, which is given as its {@link parts}. */
export function cut(item: DrawItem, mask: readonly Corners[]): DrawItem {
  const points: number[] = [];
  const triangles: number[] = [];
  const { positions, uvs } = item;
  for (let t = 0; t + 2 < item.triangles.length; t += 3) {
    const whole: number[] = [];
    for (let k = 0; k < 3; k++) {
      const v = (item.triangles[t + k] ?? 0) * 2;
      whole.push(positions[v] ?? 0, positions[v + 1] ?? 0, uvs[v] ?? 0, uvs[v + 1] ?? 0);
    }
    for (const part of mask) {
      let inner = whole;
      for (let i = 0; i < part.length / 2 && inner.length > 0; i++)
        inner = side(inner, ...corner(part, i), ...corner(part, i + 1));
      const first = points.length / SIZE;
      const n = inner.length / SIZE;
      points.push(...inner);
      for (let i = 1; i + 1 < n; i++) triangles.push(first, first + i, first + i + 1);
    }
  }
  const n = points.length / SIZE;
  const out = {
    ...item,
    positions: new Float32Array(n * 2),
    uvs: new Float32Array(n * 2),
    triangles: Uint16Array.from(triangles),
  };
  for (let i = 0; i < n; i++) {
    out.positions.set([points[i * SIZE] ?? 0, points[i * SIZE + 1] ?? 0], i * 2);
    out.uvs.set([points[i * SIZE + 2] ?? 0, points[i * SIZE + 3] ?? 0], i * 2);
  }
  return out;
}
