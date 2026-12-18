/** Pure geometry for the study's blocks: where things go, in pixels. */

export type P = { x: number; y: number };

/** `n` points around an ellipse, clockwise from the top; one point sits in the middle. */
export function ring(n: number, c: P, rx: number, ry: number): P[] {
  if (n === 1) return [c];
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: c.x + rx * Math.cos(a), y: c.y + ry * Math.sin(a) };
  });
}

/**
 * Columns and rows for a left-to-right map: a node sits one column right of the first node that
 * points to it. Starts from nodes nothing points to (or the first, when all are in a loop).
 */
export function layers(
  ids: string[],
  edges: { from: string; to: string }[],
): { col: number; row: number }[] {
  const known = new Set(ids);
  const next = new Map<string, string[]>();
  const pointed = new Set<string>();
  for (const e of edges) {
    if (!known.has(e.from) || !known.has(e.to) || e.from === e.to) continue;
    next.set(e.from, [...(next.get(e.from) ?? []), e.to]);
    pointed.add(e.to);
  }
  const depth = new Map<string, number>();
  const walk = (roots: string[]) => {
    for (const r of roots) depth.set(r, 0);
    const queue = [...roots];
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      for (const to of next.get(id) ?? []) {
        if (depth.has(to)) continue;
        depth.set(to, (depth.get(id) ?? 0) + 1);
        queue.push(to);
      }
    }
  };
  walk(ids.filter((id) => !pointed.has(id)));
  for (const id of ids) if (!depth.has(id)) walk([id]);
  const rows = new Map<number, number>();
  return ids.map((id) => {
    const col = depth.get(id) ?? 0;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    return { col, row };
  });
}

/** Lanes for things at `xs`, each `size` wide, so none overlap in a lane: the first lane with room. */
export function stagger(xs: number[], size: number): number[] {
  const ends: number[] = [];
  const lanes = xs.map(() => 0);
  const order = xs.map((_, i) => i).sort((a, b) => (xs[a] ?? 0) - (xs[b] ?? 0));
  for (const i of order) {
    const x = xs[i] ?? 0;
    let lane = ends.findIndex((end) => end <= x);
    if (lane < 0) lane = ends.push(0) - 1;
    ends[lane] = x + size;
    lanes[i] = lane;
  }
  return lanes;
}

/** Round tick values covering `lo`…`hi`, about `count` steps. */
export function ticks(lo: number, hi: number, count = 4): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo)
    return [Number.isFinite(lo) ? lo : 0];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) {
    out.push(+v.toFixed(10));
  }
  return out;
}

/** Each value as a share of the largest (0…1); none known: all the same. */
export function fractions(values: (number | undefined)[]): number[] {
  const known = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (known.length === 0) return values.map(() => 1);
  const max = Math.max(...known.map(Math.abs)) || 1;
  return values.map((v) => (typeof v === "number" && v > 0 ? Math.min(1, v / max) : 0));
}

/** Where a line from `a` toward `b` leaves an ellipse of radii `rx`, `ry` around `a`. */
export function exit(a: P, b: P, rx: number, ry: number): P {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d === 0 || rx <= 0 || ry <= 0) return a;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const s = Math.min(d / 2, 1 / Math.hypot(ux / rx, uy / ry));
  return { x: a.x + ux * s, y: a.y + uy * s };
}

/**
 * A wire from `a` to `b` bowed sideways by `bend` × its length (positive bows left of the way it
 * goes, which is outward on a clockwise ring): its path (ending where the head starts), its
 * arrowhead and its middle (for a label).
 */
export function wire(a: P, b: P, bend = 0, head = 8): { path: string; head: string; mid: P } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const c = { x: (a.x + b.x) / 2 + dy * bend, y: (a.y + b.y) / 2 - dx * bend };
  const len = Math.hypot(b.x - c.x, b.y - c.y) || 1;
  const ux = (b.x - c.x) / len;
  const uy = (b.y - c.y) / len;
  const base = { x: b.x - ux * head, y: b.y - uy * head };
  const w = head / 2;
  const n = (v: number) => +v.toFixed(1);
  return {
    path: `M${n(a.x)} ${n(a.y)} Q${n(c.x)} ${n(c.y)} ${n(base.x)} ${n(base.y)}`,
    head: `M${n(b.x)} ${n(b.y)} L${n(base.x - uy * w)} ${n(base.y + ux * w)} L${n(base.x + uy * w)} ${n(base.y - ux * w)}Z`,
    mid: { x: 0.25 * a.x + 0.5 * c.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * c.y + 0.25 * b.y },
  };
}

/** `12.50` → `12.5`: a number as people write it. */
export function num(v: number): string {
  return Number.isFinite(v) ? (+v.toFixed(2)).toLocaleString("en-US") : "";
}
