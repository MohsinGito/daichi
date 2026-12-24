import type { BodyFile, Template } from "../../src/rig/body";
import type { MoveFile, PoseFile } from "./move";

/**
 * A joint's name changed everywhere it appears (the body, the scene and every move), so the files
 * never disagree. Build's joint edits and `daichi anim joint` both use these.
 */

/** The part of `scene.json` a joint name reaches: which joint each piece moves with. */
export interface SceneLike {
  pieces: { name: string; joint?: string }[];
}

/** The files a joint edit can change. `moves` by move name; only changed moves come back new. */
export interface Rigging<S extends SceneLike = SceneLike> {
  body: BodyFile;
  scene: S | null;
  moves: Record<string, MoveFile>;
}

type Change<T> = { [K in keyof T]?: T[K] | undefined };

/** `p` with `change` on top; fields set to undefined are left out. */
function withChange<T extends object>(p: T, change: Change<T>): T {
  const next: Record<string, unknown> = { ...p, ...change };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  return next as T;
}

/** The joint a scene piece moves with: its own, else the body's for it. */
export const pieceJoint = (body: BodyFile, scene: SceneLike, name: string): string | undefined =>
  scene.pieces.find((p) => p.name === name)?.joint ??
  body.pieces.find((p) => p.name === name)?.joint;

/** What a joint name becomes: the same, another, or (null) gone. */
export type Remap = (joint: string) => string | null;

function renameKeys<T>(
  m: Record<string, T> | undefined,
  key: Remap,
): Record<string, T> | undefined {
  if (!m) return m;
  let changed = false;
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(m)) {
    const n = key(k);
    if (n !== k) changed = true;
    if (n !== null) out[n] = v;
  }
  return changed ? out : m;
}

function list(names: string[] | undefined, key: Remap): string[] | undefined {
  if (!names) return names;
  const out = names.map(key).filter((n): n is string => n !== null);
  return out.length === names.length && out.every((n, i) => n === names[i]) ? names : out;
}

/** Mesh weights `[joint, w]` with joints moved by `ref` (two on one joint add up). */
function weights(w: [string, number][][], ref: Remap): [string, number][][] {
  return w.map((vertex) => {
    const out = new Map<string, number>();
    for (const [j, v] of vertex) {
      const n = ref(j) ?? j;
      out.set(n, (out.get(n) ?? 0) + v);
    }
    return [...out];
  });
}

type Mesh = NonNullable<BodyFile["pieces"][number]["mesh"]>;
const mesh = (m: Mesh, ref: Remap): Mesh => ({ ...m, weights: weights(m.weights, ref) });

/**
 * The body with joint names changed: `key` for what belongs to a joint (its stance, a chain, a
 * follow's joints) and drops with it; `ref` for what sits on a joint and moves to another
 * (pieces, points, a handle's space).
 */
export function remapBody(b: BodyFile, key: Remap, ref: Remap): BodyFile {
  const on = (j: string) => ref(j) ?? j;
  const out: BodyFile = {
    ...b,
    pieces: b.pieces.map((p) => {
      const to = p.to === undefined ? undefined : (key(p.to) ?? undefined);
      // A bendy piece bends over the joints its weights now point at (a gone joint's go to its
      // heir); with fewer than two it just rides its joint.
      const bones = p.bones && [...new Set(p.bones.map(on))];
      let shapes = p.shapes;
      if (shapes && Object.values(shapes).some((s) => s.pull)) {
        shapes = Object.fromEntries(
          Object.entries(shapes).map(([k, s]) => [
            k,
            s.pull ? { ...s, pull: { ...s.pull, joint: on(s.pull.joint) } } : s,
          ]),
        );
      }
      return withChange(p, {
        joint: on(p.joint),
        to,
        bones: bones && bones.length >= 2 ? bones : undefined,
        mesh: p.mesh ? mesh(p.mesh, ref) : undefined,
        meshes: p.meshes
          ? Object.fromEntries(Object.entries(p.meshes).map(([k, m]) => [k, mesh(m, ref)]))
          : undefined,
        shapes,
      });
    }),
  };
  const stance = renameKeys(b.stance, key);
  if (stance) out.stance = stance;
  if (b.handles)
    out.handles = b.handles.flatMap((h) => {
      const joint = key(h.joint);
      if (joint === null) return [];
      const chain = list(h.chain, key);
      return [
        withChange(h, {
          joint,
          chain: chain?.length ? chain : undefined,
          in: h.in === undefined ? undefined : (ref(h.in) ?? undefined),
        }),
      ];
    });
  if (b.follows)
    out.follows = b.follows.flatMap((f) => {
      const target = key(f.target);
      const joints = list(f.joints, key) ?? [];
      return target === null || !joints.length ? [] : [{ ...f, target, joints }];
    });
  if (b.dangles)
    out.dangles = b.dangles.flatMap((d) => {
      const bones = list(d.bones, key);
      if (d.bones?.length && !bones?.length) return [];
      return [withChange(d, { parent: on(d.parent), bones })];
    });
  if (b.points) out.points = b.points.map((p) => ({ ...p, joint: on(p.joint) }));
  if (b.hitboxes) out.hitboxes = b.hitboxes.map((p) => ({ ...p, joint: on(p.joint) }));
  if (b.masks) out.masks = b.masks.map((p) => ({ ...p, joint: on(p.joint) }));
  if (b.paths)
    out.paths = b.paths.flatMap((p) => {
      const joints = list(p.joints, key) ?? [];
      return joints.length ? [{ ...p, joint: on(p.joint), joints }] : [];
    });
  return out;
}

/** A move with joint names changed; goals named after a handle that still exists keep their name. */
function remapMove(m: MoveFile, key: Remap, ref: Remap, handles: Set<string>): MoveFile {
  const goalKey: Remap = (k) => (handles.has(k) ? k : key(k));
  const poses = m.poses.map((p) => {
    const out: PoseFile = { at: p.at };
    for (const [k, v] of Object.entries(p)) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const n = goalKey(k);
        if (n === null) continue;
        const g = v as { in?: string };
        out[n] = (
          g.in === undefined ? g : withChange(g, { in: ref(g.in) ?? undefined })
        ) as PoseFile[string];
      } else out[k] = v;
    }
    return out;
  });
  const next: MoveFile = { ...m, poses };
  const curves = renameKeys(m.curves, key);
  if (curves) next.curves = curves;
  if (m.layers)
    next.layers = m.layers.map((l) => ({ ...l, curves: renameKeys(l.curves, key) ?? {} }));
  const offsets = renameKeys(m.offsets, key);
  if (offsets) next.offsets = offsets;
  const mask = list(m.mask, key);
  if (mask) next.mask = mask;
  if (m.beats)
    next.beats = m.beats.map((b) =>
      b.on === undefined ? b : withChange(b, { on: ref(b.on) ?? undefined }),
    );
  return next;
}

/** The handle names the Pose tool has for a body (its template's and its own). */
function handleNames(body: BodyFile, template: Template | undefined): Set<string> {
  const joints = new Set(body.joints.map((j) => j.name));
  return new Set([
    ...(body.handles ?? []).map((h) => h.name),
    ...(template?.handles ?? []).filter((h) => joints.has(h.joint)).map((h) => h.name),
  ]);
}

/** The scene with each piece on a remapped joint saying so itself (the body's guess goes stale). */
function remapScene<S extends SceneLike>(scene: S | null, body: BodyFile, ref: Remap): S | null {
  if (!scene) return null;
  let changed = false;
  const pieces = scene.pieces.map((p) => {
    const j = pieceJoint(body, scene, p.name);
    if (!j) return p;
    const n = ref(j);
    if (n === null || n === j) return p;
    changed = true;
    return { ...p, joint: n };
  });
  return changed ? { ...scene, pieces } : scene;
}

function remapMoves(
  moves: Record<string, MoveFile>,
  key: Remap,
  ref: Remap,
  handles: Set<string>,
): Record<string, MoveFile> {
  const out: Record<string, MoveFile> = {};
  for (const [name, m] of Object.entries(moves)) {
    const next = remapMove(m, key, ref, handles);
    out[name] = JSON.stringify(next) === JSON.stringify(m) ? m : next;
  }
  return out;
}

/**
 * Renames a joint everywhere its name appears: the body (joints, stance, pieces, meshes, handles,
 * follows, dangles, points, paths), the scene and every move. The Pose tool's handles from the
 * template find joints by name: one on the renamed joint is written into the body, so it follows.
 */
export function renameJoint<S extends SceneLike>(
  r: Rigging<S>,
  from: string,
  to: string,
  template?: Template,
): Rigging<S> {
  if (from === to || !r.body.joints.some((j) => j.name === from)) return r;
  const nm: Remap = (n) => (n === from ? to : n);
  let body = remapBody(
    {
      ...r.body,
      joints: r.body.joints.map((j) =>
        withChange(j, {
          name: nm(j.name) ?? j.name,
          parent: j.parent && (nm(j.parent) ?? undefined),
        }),
      ),
    },
    nm,
    nm,
  );
  // The template's handles on it (not hip, chest or head, which only it can say) follow it.
  const own = new Set((body.handles ?? []).map((h) => h.name));
  const follow = (template?.handles ?? []).filter(
    (h) =>
      !own.has(h.name) &&
      !h.body &&
      !h.tip &&
      (h.joint === from || h.in === from || h.chain?.includes(from)),
  );
  if (follow.length)
    body = {
      ...body,
      handles: [
        ...(body.handles ?? []),
        ...follow.map((h) =>
          withChange<NonNullable<BodyFile["handles"]>[number]>(
            { name: h.name, joint: nm(h.joint) ?? h.joint },
            {
              chain: h.chain?.map((c) => nm(c) ?? c),
              in: h.in ? (nm(h.in) ?? h.in) : undefined,
              pin: h.pin || undefined,
            },
          ),
        ),
      ],
    };
  return {
    body,
    scene: remapScene(r.scene, r.body, nm),
    moves: remapMoves(r.moves, nm, nm, handleNames(body, template)),
  };
}

/**
 * Deletes a joint and everything under it, as Spine does: the joints below, the pieces, hit
 * boxes, masks and points on them; moves drop their keys. Weights and other things that only
 * point at a gone joint go to the joint above. A string says why it can't go (no joint would be
 * left: pieces need one).
 */
export function deleteJoint<S extends SceneLike>(
  r: Rigging<S>,
  name: string,
  template?: Template,
): Rigging<S> | string {
  const joints = r.body.joints;
  const j = joints.find((x) => x.name === name);
  if (!j) return r;
  const gone = new Set([name]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const x of joints)
      if (x.parent && gone.has(x.parent) && !gone.has(x.name)) {
        gone.add(x.name);
        grew = true;
      }
  }
  const heir =
    j.parent && joints.some((x) => x.name === j.parent)
      ? j.parent
      : joints.find((x) => !gone.has(x.name))?.name;
  if (!heir) return "A character needs at least one joint.";
  const on = (p: { joint: string }) => !gone.has(p.joint);
  const pieceGone = (n: string) => {
    const at = r.scene
      ? pieceJoint(r.body, r.scene, n)
      : r.body.pieces.find((p) => p.name === n)?.joint;
    return at !== undefined && gone.has(at);
  };
  const key: Remap = (n) => (gone.has(n) ? null : n);
  const ref: Remap = (n) => (gone.has(n) ? heir : n);
  const b = r.body;
  const body = remapBody(
    withChange(b, {
      joints: joints.filter((x) => !gone.has(x.name)),
      pieces: b.pieces.filter((p) => !pieceGone(p.name)),
      points: b.points?.filter(on),
      hitboxes: b.hitboxes?.filter(on),
      masks: b.masks?.filter(on),
    }),
    key,
    ref,
  );
  const scene = r.scene && { ...r.scene, pieces: r.scene.pieces.filter((p) => !pieceGone(p.name)) };
  // Keys of what went with it (pieces, hit boxes, masks, follows, paths) go from every move too.
  const left = new Set(namesIn(body, scene));
  const dropped = new Set(namesIn(r.body, r.scene).filter((n) => !left.has(n)));
  const moves = Object.fromEntries(
    Object.entries(r.moves).map(([k, m]) => [k, dropKeysOf(m, dropped)]),
  );
  return {
    body,
    scene: remapScene(scene, r.body, ref),
    moves: remapMoves(moves, key, ref, handleNames(body, template)),
  };
}

/** Everything a move can key by name besides joints: pieces, hit boxes, masks, follows, paths. */
function namesIn(b: BodyFile, scene: SceneLike | null): string[] {
  return [
    ...b.pieces.map((p) => p.name),
    ...(scene?.pieces ?? []).map((p) => p.name),
    ...[b.hitboxes, b.masks, b.points, b.follows, b.paths].flatMap((l) =>
      (l ?? []).map((x) => x.name),
    ),
  ];
}

/** A move without the keys of `gone` names (the same move when it had none). */
function dropKeysOf(m: MoveFile, gone: Set<string>): MoveFile {
  if (!gone.size) return m;
  const keep = <T>(r: Record<string, T> | undefined, name = (k: string) => k) =>
    r && Object.fromEntries(Object.entries(r).filter(([k]) => !gone.has(name(k))));
  const next: MoveFile = withChange(m, {
    colors: keep(m.colors),
    looks: keep(m.looks),
    // Shape keys are by `piece.shape`.
    shapes: keep(m.shapes, (k) => (k.includes(".") ? k.slice(0, k.lastIndexOf(".")) : k)),
    paths: keep(m.paths),
    follows: keep(m.follows),
    deforms: keep(m.deforms),
    order: m.order?.map((o) =>
      withChange(o, {
        front: o.front?.filter((n) => !gone.has(n)),
        back: o.back?.filter((n) => !gone.has(n)),
        above:
          o.above &&
          Object.fromEntries(
            Object.entries(o.above).filter(([k, v]) => !gone.has(k) && !gone.has(v)),
          ),
      }),
    ),
  });
  return JSON.stringify(next) === JSON.stringify(m) ? m : next;
}
