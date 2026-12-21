import type { BodyFile, BodyMesh, BodyPiece, Pt } from "@daichi/runtime/rig";

/**
 * Bendy pictures in Build (doc 19, meshes): the joints a piece bends with (`bones`), and its mesh
 * edited by hand: points moved, added and taken away. Points are canvas pixels (the parts'
 * space, y down); the first `hull` of them are the outline, in order. A hand-edited mesh is
 * marked `painted`, so the engine's remesh keeps it; Auto drops it for a fresh one.
 */

// ── the joints it bends with ──────────────────────────────────────────────

/** The joints a piece bends with, in order: its `bones`, else its joint and `to`, else its joint. */
export function bendJoints(piece: BodyPiece): string[] {
  if ((piece.bones?.length ?? 0) >= 2) return [...(piece.bones ?? [])];
  return piece.to ? [piece.joint, piece.to] : [piece.joint];
}

/** Whether the piece bends (two joints or more). */
export function bends(piece: BodyPiece): boolean {
  return bendJoints(piece).length >= 2;
}

/**
 * The piece bends with these joints (one or none: it moves stiff with its joint). A hand-edited
 * mesh keeps its points: a joint taken away hands its pull to the joints left, a new one starts
 * with none (paint it in).
 */
export function setBendJoints(body: BodyFile, name: string, joints: string[]): BodyFile {
  const list = [...new Set(joints)];
  return {
    ...body,
    pieces: body.pieces.map((p) => {
      if (p.name !== name) return p;
      const { bones: _b, to: _t, ...rest } = p;
      const next: BodyPiece = list.length >= 2 ? { ...rest, bones: list } : rest;
      if (!p.mesh) return next;
      if (list.length < 2) {
        const { mesh: _m, ...stiff } = next;
        return stiff;
      }
      if (!p.mesh.painted) return { ...next, mesh: p.mesh };
      const keep = new Set(list);
      const weights = p.mesh.weights.map((w) => {
        const left = w.filter(([j]) => keep.has(j));
        const sum = left.reduce((s, [, v]) => s + v, 0);
        if (sum <= 0) return [[list[0] as string, 1] as [string, number]];
        return left.map(([j, v]) => [j, round4(v / sum)] as [string, number]);
      });
      return { ...next, mesh: { ...p.mesh, weights } };
    }),
  };
}

/** The body with the piece's mesh dropped, so the engine makes a fresh one (Auto). */
export function clearMesh(body: BodyFile, name: string): BodyFile {
  return {
    ...body,
    pieces: body.pieces.map((p) => {
      if (p.name !== name) return p;
      const { mesh: _m, ...rest } = p;
      return rest;
    }),
  };
}

/** The body with the piece's mesh replaced. */
export function withMesh(body: BodyFile, name: string, mesh: BodyMesh): BodyFile {
  return { ...body, pieces: body.pieces.map((p) => (p.name === name ? { ...p, mesh } : p)) };
}

// ── shared meshes ─────────────────────────────────────────────────────────

/** The piece whose mesh this one uses: the one it shares (`meshOf`, when that has a mesh), else itself. */
export function meshSource(body: BodyFile, piece: BodyPiece): BodyPiece {
  const from = piece.meshOf ? body.pieces.find((p) => p.name === piece.meshOf) : undefined;
  return from?.mesh ? from : piece;
}

/** Pieces whose mesh `name` could share: other pieces with a mesh of their own. */
export function meshSources(body: BodyFile, name: string): string[] {
  return body.pieces.filter((p) => p.name !== name && p.mesh && !p.meshOf).map((p) => p.name);
}

/**
 * The piece uses the mesh of `from` in place of its own (its own goes), or with null its own
 * again (the engine makes one when it bends).
 */
export function setMeshOf(body: BodyFile, name: string, from: string | null): BodyFile {
  return {
    ...body,
    pieces: body.pieces.map((p) => {
      if (p.name !== name) return p;
      const { mesh: _m, meshOf: _o, ...rest } = p;
      return from ? { ...rest, meshOf: from } : rest;
    }),
  };
}

// ── points ────────────────────────────────────────────────────────────────

const round4 = (v: number) => Math.round(v * 10000) / 10000;
const tenth = (v: number) => Math.round(v * 10) / 10;

/** Point `i` of a mesh. */
export function pointOf(mesh: BodyMesh, i: number): Pt {
  return [mesh.vertices[i * 2] ?? 0, mesh.vertices[i * 2 + 1] ?? 0];
}

/** How many points a mesh has. */
export function pointCount(mesh: BodyMesh): number {
  return mesh.vertices.length / 2;
}

/** The points moved by `by` (canvas px); the triangles stay as they are. */
export function movePoints(mesh: BodyMesh, points: readonly number[], by: Pt): BodyMesh {
  const vertices = [...mesh.vertices];
  for (const i of new Set(points)) {
    if (i < 0 || i >= vertices.length / 2) continue;
    vertices[i * 2] = tenth((vertices[i * 2] ?? 0) + by[0]);
    vertices[i * 2 + 1] = tenth((vertices[i * 2 + 1] ?? 0) + by[1]);
  }
  return { ...mesh, vertices, painted: true };
}

/** The nearest point within `radius`, or -1. */
export function nearestPoint(mesh: BodyMesh, at: Pt, radius: number): number {
  let best = -1;
  let dist = radius;
  for (let i = 0; i < pointCount(mesh); i++) {
    const [x, y] = pointOf(mesh, i);
    const d = Math.hypot(x - at[0], y - at[1]);
    if (d < dist) {
      dist = d;
      best = i;
    }
  }
  return best;
}

/** Points inside a box (canvas px, any two corners). */
export function pointsIn(mesh: BodyMesh, a: Pt, b: Pt): number[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const out: number[] = [];
  for (let i = 0; i < pointCount(mesh); i++) {
    const [x, y] = pointOf(mesh, i);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.push(i);
  }
  return out;
}

type Weights = [string, number][];

/** Weights mixed by share (at most four joints, normalized). */
function mix(parts: { w: Weights; k: number }[]): Weights {
  const total = new Map<string, number>();
  for (const { w, k } of parts) for (const [j, v] of w) total.set(j, (total.get(j) ?? 0) + v * k);
  const kept = [...total]
    .filter(([, v]) => v > 0.002)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const sum = kept.reduce((s, [, v]) => s + v, 0);
  return sum > 0 ? kept.map(([j, v]) => [j, round4(v / sum)]) : [];
}

function orient(a: Pt, b: Pt, c: Pt): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Barycentric shares of `p` in triangle abc, or null when it is outside. */
function inside(a: Pt, b: Pt, c: Pt, p: Pt): [number, number, number] | null {
  const area = orient(a, b, c);
  if (Math.abs(area) < 1e-9) return null;
  const u = orient(b, c, p) / area;
  const v = orient(c, a, p) / area;
  const w = 1 - u - v;
  return u >= -1e-9 && v >= -1e-9 && w >= -1e-9 ? [u, v, w] : null;
}

/** Distance from `p` to segment ab, and how far along it the nearest spot is (0..1). */
function toSegment(p: Pt, a: Pt, b: Pt): { d: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return { d: Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t)), t };
}

/**
 * A point added at `at`: inside the mesh it joins the inside points, near the outline (within
 * `reach` px) it joins the outline between the two points it sits by. Its weights blend those
 * around it. Null when it is neither.
 */
export function addPoint(mesh: BodyMesh, at: Pt, reach: number): BodyMesh | null {
  const p: Pt = [tenth(at[0]), tenth(at[1])];
  const t = mesh.triangles;
  for (let i = 0; i + 2 < t.length; i += 3) {
    const [a, b, c] = [t[i] ?? 0, t[i + 1] ?? 0, t[i + 2] ?? 0];
    const s = inside(pointOf(mesh, a), pointOf(mesh, b), pointOf(mesh, c), p);
    if (!s) continue;
    const w = mix([
      { w: mesh.weights[a] ?? [], k: s[0] },
      { w: mesh.weights[b] ?? [], k: s[1] },
      { w: mesh.weights[c] ?? [], k: s[2] },
    ]);
    const vertices = [...mesh.vertices, p[0], p[1]];
    const weights = [...mesh.weights, w];
    return retriangulated({ ...mesh, vertices, weights, painted: true });
  }
  // Near the outline: between the two outline points it is closest to.
  let edge = -1;
  let best = reach;
  let along = 0;
  for (let i = 0; i < mesh.hull; i++) {
    const s = toSegment(p, pointOf(mesh, i), pointOf(mesh, (i + 1) % mesh.hull));
    if (s.d < best) {
      best = s.d;
      edge = i;
      along = s.t;
    }
  }
  if (edge < 0) return null;
  const a = edge;
  const b = (edge + 1) % mesh.hull;
  const w = mix([
    { w: mesh.weights[a] ?? [], k: 1 - along },
    { w: mesh.weights[b] ?? [], k: along },
  ]);
  return insertHull(mesh, edge + 1, p, w);
}

/** A point put into the outline at `slot` (the points after it move up one). */
function insertHull(mesh: BodyMesh, slot: number, p: Pt, w: Weights): BodyMesh {
  const n = pointCount(mesh);
  const points: Pt[] = [];
  const weights: Weights[] = [];
  for (let i = 0; i < n; i++) {
    if (i === slot) {
      points.push(p);
      weights.push(w);
    }
    points.push(pointOf(mesh, i));
    weights.push(mesh.weights[i] ?? []);
  }
  if (slot >= n) {
    points.push(p);
    weights.push(w);
  }
  return retriangulated({
    ...mesh,
    vertices: points.flat(),
    weights,
    hull: mesh.hull + 1,
    painted: true,
  });
}

/** The points taken away (the outline keeps three at least). Null when nothing could go. */
export function removePoints(mesh: BodyMesh, points: readonly number[]): BodyMesh | null {
  const gone = new Set(points.filter((i) => i >= 0 && i < pointCount(mesh)));
  const hullGone = [...gone].filter((i) => i < mesh.hull).length;
  if (!gone.size || mesh.hull - hullGone < 3) return null;
  const vertices: number[] = [];
  const weights: Weights[] = [];
  for (let i = 0; i < pointCount(mesh); i++) {
    if (gone.has(i)) continue;
    vertices.push(...pointOf(mesh, i));
    weights.push(mesh.weights[i] ?? []);
  }
  return retriangulated({
    ...mesh,
    vertices,
    weights,
    hull: mesh.hull - hullGone,
    painted: true,
  });
}

/** The mesh with fresh triangles over its points (inside points dropped when outside the outline). */
function retriangulated(mesh: BodyMesh): BodyMesh {
  const pts: Pt[] = [];
  for (let i = 0; i < pointCount(mesh); i++) pts.push(pointOf(mesh, i));
  return { ...mesh, triangles: triangulate(pts, mesh.hull) };
}

// ── outline from the picture, points where it bends ───────────────────────

/** Whether `p` is inside polygon `poly`. */
function inPoly(p: Pt, poly: readonly Pt[]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Pt;
    const b = poly[j] as Pt;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      on = !on;
  }
  return on;
}

/** Distance from `p` to the polygon's edge. */
function polyDist(p: Pt, poly: readonly Pt[]): number {
  let d = Number.POSITIVE_INFINITY;
  for (let i = 0; i < poly.length; i++)
    d = Math.min(d, toSegment(p, poly[i] as Pt, poly[(i + 1) % poly.length] as Pt).d);
  return d;
}

/** The pull at `p` from the mesh around it: blended over its triangle, else its nearest outline edge. */
function weightsAt(mesh: BodyMesh, p: Pt): Weights {
  const t = mesh.triangles;
  for (let i = 0; i + 2 < t.length; i += 3) {
    const [a, b, c] = [t[i] ?? 0, t[i + 1] ?? 0, t[i + 2] ?? 0];
    const s = inside(pointOf(mesh, a), pointOf(mesh, b), pointOf(mesh, c), p);
    if (s)
      return mix([
        { w: mesh.weights[a] ?? [], k: s[0] },
        { w: mesh.weights[b] ?? [], k: s[1] },
        { w: mesh.weights[c] ?? [], k: s[2] },
      ]);
  }
  let best = { d: Number.POSITIVE_INFINITY, t: 0, i: -1 };
  for (let i = 0; i < mesh.hull; i++) {
    const s = toSegment(p, pointOf(mesh, i), pointOf(mesh, (i + 1) % mesh.hull));
    if (s.d < best.d) best = { ...s, i };
  }
  if (best.i < 0) return [];
  return mix([
    { w: mesh.weights[best.i] ?? [], k: 1 - best.t },
    { w: mesh.weights[(best.i + 1) % mesh.hull] ?? [], k: best.t },
  ]);
}

/** The usual spacing of points in a mesh this size (the engine's grid). */
function spacing(mesh: BodyMesh): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < mesh.hull; i++) {
    const [x, y] = pointOf(mesh, i);
    xs.push(x);
    ys.push(y);
  }
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  return Math.max(10, Math.min(40, Math.min(w, h) / 3.5, Math.max(w, h) / 6));
}

/**
 * The mesh with a new outline (traced from the picture): inside points still inside it stay, with
 * their pull; outline points take the pull of the mesh where they land. Null when it has fewer
 * than three points.
 */
export function withOutline(mesh: BodyMesh, outline: readonly Pt[]): BodyMesh | null {
  if (outline.length < 3) return null;
  const edge = spacing(mesh) * 0.2;
  const points: Pt[] = outline.map((p) => [tenth(p[0]), tenth(p[1])]);
  const weights: Weights[] = points.map((p) => weightsAt(mesh, p));
  for (let i = mesh.hull; i < pointCount(mesh); i++) {
    const p = pointOf(mesh, i);
    if (!inPoly(p, outline) || polyDist(p, outline) < edge) continue;
    points.push(p);
    weights.push(mesh.weights[i] ?? []);
  }
  return retriangulated({
    ...mesh,
    vertices: points.flat(),
    weights,
    hull: outline.length,
    painted: true,
  });
}

/** Where a joint's bone runs on the canvas: its dot to its tip, else to its first child's dot. */
export function boneSegments(body: BodyFile, joints: readonly string[]): [Pt, Pt][] {
  return joints.flatMap((name): [Pt, Pt][] => {
    const j = body.joints.find((x) => x.name === name);
    if (!j) return [];
    const child = body.joints.find((c) => c.parent === name);
    return [[j.at, j.tip ?? child?.at ?? j.at]];
  });
}

/**
 * Inside points where the piece bends: along each bone, and in a row across where one bone meets
 * the next, so a bend has points to fold on. Points too near the edge or another point are left
 * out; each new one takes the pull already painted where it lands. Null when none fit.
 */
export function fillBends(mesh: BodyMesh, bones: readonly [Pt, Pt][]): BodyMesh | null {
  const grid = spacing(mesh);
  const step = grid * 0.7;
  const hull = Array.from({ length: mesh.hull }, (_, i) => pointOf(mesh, i));
  const all: Pt[] = Array.from({ length: pointCount(mesh) }, (_, i) => pointOf(mesh, i));
  const added: { p: Pt; w: Weights }[] = [];
  const add = (p: Pt) => {
    if (!inPoly(p, hull) || polyDist(p, hull) < grid * 0.35) return;
    if (all.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < grid * 0.45)) return;
    const at: Pt = [tenth(p[0]), tenth(p[1])];
    all.push(at);
    added.push({ p: at, w: weightsAt(mesh, at) });
  };
  const dir = ([a, b]: [Pt, Pt]): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return len > 0 ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [0, 0];
  };
  bones.forEach((bone, i) => {
    const [a, b] = bone;
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k <= n; k++)
      add([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    const before = bones[i - 1];
    if (!before) return;
    // Across the bend: square to the two bones' mean direction, out to the outline both ways.
    const [u, v] = [dir(before), dir(bone)];
    const len = Math.hypot(u[0] + v[0], u[1] + v[1]);
    const d: Pt = len > 1e-6 ? [(u[0] + v[0]) / len, (u[1] + v[1]) / len] : u;
    const across: Pt = [-d[1], d[0]];
    for (const side of [1, -1])
      for (let k = 1; k < 200; k++) {
        const p: Pt = [a[0] + across[0] * step * k * side, a[1] + across[1] * step * k * side];
        if (!inPoly(p, hull)) break;
        add(p);
      }
  });
  if (!added.length) return null;
  return retriangulated({
    ...mesh,
    vertices: [...mesh.vertices, ...added.flatMap((a) => a.p)],
    weights: [...mesh.weights, ...added.map((a) => a.w)],
    painted: true,
  });
}

// ── triangles (the engine's way: `crates/engine/src/rig/geom.rs`) ─────────

type Tri = [number, number, number];

/** Ear-clipping of the outline (any winding): index triples. */
function earClip(pts: readonly Pt[]): number[] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i] as Pt;
    const b = pts[(i + 1) % n] as Pt;
    area += a[0] * b[1] - b[0] * a[1];
  }
  const idx = Array.from({ length: n }, (_, i) => i);
  if (area < 0) idx.reverse();
  const at = (i: number) => pts[i] as Pt;
  const out: number[] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10_000) {
    let cut = false;
    const len = idx.length;
    for (let i = 0; i < len; i++) {
      const a = idx[(i + len - 1) % len] as number;
      const b = idx[i] as number;
      const c = idx[(i + 1) % len] as number;
      if (orient(at(a), at(b), at(c)) <= 0) continue;
      const blocked = idx.some(
        (p) =>
          p !== a &&
          p !== b &&
          p !== c &&
          orient(at(a), at(b), at(p)) >= 0 &&
          orient(at(b), at(c), at(p)) >= 0 &&
          orient(at(c), at(a), at(p)) >= 0,
      );
      if (blocked) continue;
      out.push(a, b, c);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(...(idx as Tri));
  return out;
}

function inCircle(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const [ax, ay] = [a[0] - d[0], a[1] - d[1]];
  const [bx, by] = [b[0] - d[0], b[1] - d[1]];
  const [cx, cy] = [c[0] - d[0], c[1] - d[1]];
  const det =
    (ax * ax + ay * ay) * (bx * cy - cx * by) -
    (bx * bx + by * by) * (ax * cy - cx * ay) +
    (cx * cx + cy * cy) * (ax * by - bx * ay);
  return orient(a, b, c) > 0 ? det > 1e-9 : det < -1e-9;
}

/**
 * Outline (points `0..hull`) ear-clipped, then the inside points put in with Delaunay flips.
 * Outline edges never flip, so every triangle stays inside it; inside points outside the outline
 * are left out of the triangles.
 */
export function triangulate(pts: readonly Pt[], hull: number): number[] {
  const p = (i: number) => pts[i] as Pt;
  const ccw = (t: Tri): Tri => (orient(p(t[0]), p(t[1]), p(t[2])) < 0 ? [t[0], t[2], t[1]] : t);
  const ear = earClip(pts.slice(0, hull));
  const tris: Tri[] = [];
  for (let i = 0; i + 2 < ear.length; i += 3)
    tris.push(ccw([ear[i] as number, ear[i + 1] as number, ear[i + 2] as number]));
  const hullEdge = (a: number, b: number) =>
    a < hull && b < hull && (Math.abs(a - b) === 1 || Math.abs(a - b) === hull - 1);
  const legalize = (stack: [number, number][]) => {
    let guard = 0;
    while (stack.length && guard++ < 100_000) {
      const [a, b] = stack.pop() as [number, number];
      if (hullEdge(a, b)) continue;
      const ts: number[] = [];
      tris.forEach((t, i) => {
        if (t.includes(a) && t.includes(b)) ts.push(i);
      });
      if (ts.length !== 2) continue;
      const [i1, i2] = ts as [number, number];
      const c = (tris[i1] as Tri).find((v) => v !== a && v !== b) ?? 0;
      const d = (tris[i2] as Tri).find((v) => v !== a && v !== b) ?? 0;
      if (!inCircle(p(a), p(b), p(c), p(d))) continue;
      // Only flip a convex quad.
      if (orient(p(c), p(d), p(a)) * orient(p(c), p(d), p(b)) >= 0) continue;
      tris[i1] = ccw([c, d, a]);
      tris[i2] = ccw([c, d, b]);
      stack.push([a, c], [c, b], [b, d], [d, a]);
    }
  };
  legalize(
    tris.flatMap((t): [number, number][] => [
      [t[0], t[1]],
      [t[1], t[2]],
      [t[2], t[0]],
    ]),
  );
  for (let q = hull; q < pts.length; q++) {
    const i = tris.findIndex(
      ([a, b, c]) =>
        orient(p(a), p(b), p(q)) >= -1e-9 &&
        orient(p(b), p(c), p(q)) >= -1e-9 &&
        orient(p(c), p(a), p(q)) >= -1e-9,
    );
    if (i < 0) continue;
    const [a, b, c] = tris[i] as Tri;
    // On an edge: split the two triangles either side of it (one, on the outline).
    const on = (
      [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ] as Tri[]
    ).find(([u, v]) => Math.abs(orient(p(u), p(v), p(q))) < 1e-6);
    if (on) {
      const [u, v, w] = on;
      const j = tris.findIndex((t, k) => k !== i && t.includes(u) && t.includes(v));
      const x = j >= 0 ? (tris[j] as Tri).find((n) => n !== u && n !== v) : undefined;
      tris[i] = ccw([u, q, w]);
      tris.push(ccw([q, v, w]));
      const edges: [number, number][] = [
        [u, w],
        [v, w],
      ];
      if (j >= 0 && x !== undefined) {
        tris[j] = ccw([u, q, x]);
        tris.push(ccw([q, v, x]));
        edges.push([u, x], [v, x]);
      }
      legalize(edges);
      continue;
    }
    tris.splice(i, 1, ccw([a, b, q]), ccw([b, c, q]), ccw([c, a, q]));
    legalize([
      [a, b],
      [b, c],
      [c, a],
    ]);
  }
  return tris.filter((t) => Math.abs(orient(p(t[0]), p(t[1]), p(t[2]))) > 1e-6).flat();
}

// ── weights view ──────────────────────────────────────────────────────────

/** A triangle's mean pull from `joint` (0..1), for shading. */
export function triangleWeight(mesh: BodyMesh, tri: number, joint: string): number {
  let sum = 0;
  for (let k = 0; k < 3; k++) {
    const v = mesh.triangles[tri * 3 + k] ?? 0;
    sum += mesh.weights[v]?.find(([j]) => j === joint)?.[1] ?? 0;
  }
  return sum / 3;
}
