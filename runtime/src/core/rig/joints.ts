import type { BodyFile, Template } from "./body";
import type { MoveFile, PoseFile } from "./move";

/**
 * A joint's name changed everywhere it appears (the body, the scene and every move), so the files
 * never disagree. Build's joint edits and `mosim anim joint` both use these.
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
 * Deletes a joint: its children hang from its parent and its pieces move with it (a joint
 * without a parent hands its place to its first child); moves drop its keys. A string says why
 * it can't go (the last joint: pieces need one).
 */
export function deleteJoint<S extends SceneLike>(
  r: Rigging<S>,
  name: string,
  template?: Template,
): Rigging<S> | string {
  const joints = r.body.joints;
  const j = joints.find((x) => x.name === name);
  if (!j) return r;
  if (joints.length === 1) return "A character needs at least one joint.";
  const parent = j.parent && joints.some((x) => x.name === j.parent) ? j.parent : undefined;
  const kids = joints.filter((c) => c.parent === name);
  const heir = parent ?? kids[0]?.name ?? joints.find((x) => x.name !== name)?.name;
  if (!heir) return r;
  const key: Remap = (n) => (n === name ? null : n);
  const ref: Remap = (n) => (n === name ? heir : n);
  const body = remapBody(
    {
      ...r.body,
      joints: joints
        .filter((x) => x.name !== name)
        .map((x) => {
          if (x.parent !== name) return x;
          // Without a parent, the first child takes the joint's place.
          return withChange(x, { parent: x.name === heir ? undefined : heir });
        }),
    },
    key,
    ref,
  );
  return {
    body,
    scene: remapScene(r.scene, r.body, ref),
    moves: remapMoves(r.moves, key, ref, handleNames(body, template)),
  };
}
