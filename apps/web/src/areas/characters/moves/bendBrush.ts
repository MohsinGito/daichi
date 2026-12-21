import {
  type BuiltBody,
  lookVertices,
  type MeshLook,
  type Pt,
  type Rig,
} from "@daichi/runtime/rig";

/**
 * Bending a picture inside a move (bend keys, `deforms`): where its mesh points are on this frame,
 * and the grab brush that drags the points near the pointer, the nearest the most.
 */

export interface MeshNow {
  /** Points as posed now (with this frame's bend), rig space, x,y each. */
  points: Float64Array;
  /** Per point, how a canvas offset moves it in rig space: `[a, b, c, d]`, x = a·dx + b·dy. */
  turn: Float64Array;
  triangles: readonly number[];
  /** The first `hull` points are the outline, in order. */
  hull: number;
  count: number;
}

/**
 * The piece's mesh (or a hit box's corners) as posed now, or null when it has none or shows
 * another picture here.
 */
export function meshNow(rig: Rig, built: BuiltBody, piece: string): MeshNow | null {
  const pi = built.piece(piece);
  const look = pi >= 0 ? rig.lookOf(pi) : null;
  if (look?.type !== "mesh" && look?.type !== "box") return null;
  const n = look.count;
  const ex = built.bend(
    piece,
    Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : 1)),
  );
  const ey = built.bend(
    piece,
    Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 1 : 0)),
  );
  if (!ex || !ey || ex.look !== rig.looks[pi]) return null;
  const joint = rig.data.pieces[pi]?.joint ?? 0;
  const at = (deform?: Float64Array) =>
    lookVertices(rig, joint, look as MeshLook, deform, new Float64Array(n * 2));
  const points = at(rig.deform.get(`${pi}|${ex.look}`));
  const zero = at();
  const px = at(Float64Array.from(ex.offsets));
  const py = at(Float64Array.from(ey.offsets));
  const turn = new Float64Array(n * 4);
  for (let v = 0; v < n; v++) {
    const z = [zero[v * 2] ?? 0, zero[v * 2 + 1] ?? 0];
    turn[v * 4] = (px[v * 2] ?? 0) - (z[0] ?? 0);
    turn[v * 4 + 1] = (py[v * 2] ?? 0) - (z[0] ?? 0);
    turn[v * 4 + 2] = (px[v * 2 + 1] ?? 0) - (z[1] ?? 0);
    turn[v * 4 + 3] = (py[v * 2 + 1] ?? 0) - (z[1] ?? 0);
  }
  return look.type === "mesh"
    ? { points, turn, triangles: look.triangles, hull: look.hull, count: n }
    : { points, turn, triangles: [], hull: n, count: n };
}

/** How much each point (screen px, x,y each) follows a grab at `at`: 1 there, 0 at `radius`. */
export function grabWeights(points: ArrayLike<number>, at: Pt, radius: number): Float64Array {
  const n = Math.floor(points.length / 2);
  const out = new Float64Array(n);
  const r = Math.max(1, radius);
  for (let v = 0; v < n; v++) {
    const d = Math.hypot((points[v * 2] ?? 0) - at[0], (points[v * 2 + 1] ?? 0) - at[1]) / r;
    if (d < 1) out[v] = (1 - d * d) ** 2;
  }
  return out;
}

/** Canvas offsets after a grab moved the pointer `by` (rig units), each point by its weight. */
export function grabbed(
  start: readonly number[],
  weights: Float64Array,
  turn: Float64Array,
  by: Pt,
): number[] {
  const out = Array.from({ length: weights.length * 2 }, (_, i) => start[i] ?? 0);
  for (let v = 0; v < weights.length; v++) {
    const w = weights[v] ?? 0;
    if (!w) continue;
    const a = turn[v * 4] ?? 1;
    const b = turn[v * 4 + 1] ?? 0;
    const c = turn[v * 4 + 2] ?? 0;
    const d = turn[v * 4 + 3] ?? 1;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) continue;
    out[v * 2] = (out[v * 2] ?? 0) + ((d * by[0] - b * by[1]) / det) * w;
    out[v * 2 + 1] = (out[v * 2 + 1] ?? 0) + ((-c * by[0] + a * by[1]) / det) * w;
  }
  return out;
}
