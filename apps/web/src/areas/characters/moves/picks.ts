import { type CurveKey, sortKeys } from "@daichi/runtime/rig";
import { feelTiming, type MoveFile, type PoseFile, timeOfFrame } from "@daichi/runtime/tools/anim";
import {
  copyKeys,
  deleteKeys,
  isJointKey,
  type KeyClip,
  parseKey,
  pasteKeys,
  slideKeys,
  writtenFrame,
} from "./keying";
import {
  deleteLayerKey,
  type LayerKey,
  type LayerKeyKind,
  layerRows,
  moveLayerKey,
} from "./layerKeys";

/**
 * The timeline picks poses, layer keys and joint keys together, as Spine's dopesheet does: a box,
 * Mod-click or Mod+A picks any of them, and a slide, Delete or Copy acts on all of them at once.
 * A pose stands for the whole body at its frame. Ids: `pose:<index>`,
 * `layer:<kind>:<written frame>:<piece>`, and `joint|channel|frame` for joint keys.
 */

export const poseId = (index: number) => `pose:${index}`;
export const poseOf = (id: string): number | null =>
  id.startsWith("pose:") ? Number(id.slice(5)) : null;

type LayerRef = Pick<LayerKey, "kind" | "piece" | "at">;
export const layerId = (k: LayerRef) => `layer:${k.kind}:${k.at}:${k.piece}`;
export function layerOf(id: string): LayerRef | null {
  if (!id.startsWith("layer:")) return null;
  const [, kind, at, ...piece] = id.split(":");
  return { kind: kind as LayerKeyKind, at: Number(at), piece: piece.join(":") };
}

const screen = (move: MoveFile, at: number) => Math.round(timeOfFrame(at, move, feelTiming(move)));

/** Poses that can move: not the first, and not one Feel times. */
function movable(move: MoveFile): Set<number> {
  const timing = feelTiming(move);
  const first = move.poses.reduce(
    (best, p, i) => (best < 0 || p.at < (move.poses[best]?.at ?? 0) ? i : best),
    -1,
  );
  const out = new Set<number>();
  for (const t of timing.poses)
    if (t.index !== first && Math.abs(t.at - (move.poses[t.index]?.at ?? 0)) < 1e-6)
      out.add(t.index);
  return out;
}

/**
 * The poses moved to new frames: one landing on a pose that stays replaces it, and each moved
 * pose's resting keys (a joint's 0 at the pose) go with it. The new index of every old one.
 */
function placePoses(
  move: MoveFile,
  to: Map<number, number>,
): { move: MoveFile; index: Map<number, number> } {
  const landing = new Set(to.values());
  const from = new Map([...to].map(([i, at]) => [move.poses[i]?.at ?? -1, at]));
  const index = new Map<number, number>();
  const poses: PoseFile[] = [];
  move.poses.forEach((p, i) => {
    if (!to.has(i) && landing.has(p.at)) return;
    index.set(i, poses.length);
    poses.push(to.has(i) ? { ...p, at: to.get(i) ?? p.at } : p);
  });
  let curves = move.curves;
  if (curves) {
    curves = Object.fromEntries(
      Object.entries(curves).map(([joint, chans]) => [
        joint,
        Object.fromEntries(
          Object.entries(chans).map(([ch, keys]) => {
            const out: CurveKey[] = [];
            for (const k of keys ?? []) {
              const at = k[1] === 0 ? from.get(k[0]) : undefined;
              if (at !== undefined) out.push([at, ...k.slice(1)] as CurveKey);
              else if (!(k[1] === 0 && landing.has(k[0]))) out.push(k);
            }
            const seen = new Set<number>();
            return [ch, sortKeys(out).filter((k) => !seen.has(k[0]) && seen.add(k[0]))];
          }),
        ),
      ]),
    );
  }
  return { move: { ...move, poses, ...(curves ? { curves } : {}) }, index };
}

/**
 * The picked poses and keys slid `by` frames on screen (`later`: the keys after them on their
 * track come too; `copy` and `wrap` apply to joint keys). Their new ids.
 */
export function slidePicked(
  move: MoveFile,
  ids: readonly string[],
  by: number,
  opts: { later?: boolean; wrap?: number; copy?: boolean } = {},
): { move: MoveFile; ids: string[] } {
  const joints = slideKeys(move, ids, by, opts);
  let out = joints.move;
  const next: string[] = [...joints.ids];
  // Layer keys, track by track, the far end first so none lands on another still to go.
  const picked = ids.flatMap((id) => layerOf(id) ?? []);
  if (opts.copy) next.push(...picked.map(layerId));
  else {
    const going: LayerRef[] = [...picked];
    if (opts.later) {
      const start = new Map<string, number>();
      for (const k of picked) {
        const t = `${k.kind}:${k.piece}`;
        start.set(t, Math.min(start.get(t) ?? Infinity, screen(move, k.at)));
      }
      for (const r of layerRows(move))
        for (const k of r.keys) {
          const s = start.get(`${k.kind}:${k.piece}`);
          if (s !== undefined && k.frame >= s && !picked.some((p) => layerId(p) === layerId(k)))
            going.push(k);
        }
    }
    going.sort((a, b) => (by > 0 ? b.at - a.at : a.at - b.at));
    for (const k of going) {
      const f = Math.max(0, screen(out, k.at) + by);
      const at = writtenFrame(out, f);
      out = moveLayerKey(out, k, f);
      next.push(layerId({ ...k, at }));
    }
  }
  // Poses last: moving them changes how Feel times the rest.
  const poses = ids.flatMap((id) => poseOf(id) ?? []);
  if (!poses.length) return { move: out, ids: next };
  const can = movable(out);
  const first = Math.min(...out.poses.map((p) => p.at));
  const going = new Set(poses.filter((i) => can.has(i)));
  if (opts.later && going.size) {
    const s = Math.min(...[...going].map((i) => out.poses[i]?.at ?? 0));
    out.poses.forEach((p, i) => {
      if (p.at >= s && can.has(i)) going.add(i);
    });
  }
  const to = new Map<number, number>();
  if (!opts.copy)
    for (const i of going) {
      const at = out.poses[i]?.at ?? 0;
      to.set(i, Math.max(first + 1, Math.min(out.length, Math.round(at + by))));
    }
  const placed = placePoses(out, to);
  for (const i of new Set([...poses, ...going])) {
    const n = placed.index.get(i);
    if (n !== undefined) next.push(poseId(n));
  }
  return { move: placed.move, ids: next };
}

/** The move without the picked poses (but its first) and keys. */
export function deletePicked(move: MoveFile, ids: Iterable<string>): MoveFile {
  const all = [...ids];
  let out = deleteKeys(move, all);
  for (const k of all.flatMap((id) => layerOf(id) ?? [])) out = deleteLayerKey(out, k);
  const first = Math.min(...move.poses.map((p) => p.at));
  const gone = new Set(all.flatMap((id) => poseOf(id) ?? []));
  return {
    ...out,
    poses: out.poses.filter((p, i) => !gone.has(i) || p.at === first),
  };
}

/** Copied poses and joint keys, each counted in frames on screen from the first copied. */
export interface PickClip {
  keys: KeyClip;
  poses: { offset: number; pose: PoseFile }[];
}

export function copyPicked(move: MoveFile, ids: Iterable<string>): PickClip {
  const all = [...ids];
  const timing = feelTiming(move);
  const at = (f: number) => timeOfFrame(f, move, timing);
  const keys = copyKeys(move, all);
  const keyFrames = all.filter(isJointKey).map((id) => at(parseKey(id).at));
  const poses = all.flatMap((id) => {
    const i = poseOf(id);
    const pose = i === null ? undefined : move.poses[i];
    return pose ? [pose] : [];
  });
  const first = Math.min(...keyFrames, ...poses.map((p) => at(p.at)));
  const shift = keyFrames.length ? Math.round(Math.min(...keyFrames) - first) : 0;
  return {
    keys: keys.map((k) => ({ ...k, offset: k.offset + shift })),
    poses: poses.map((pose) => ({ offset: Math.round(at(pose.at) - first), pose })),
  };
}

/** Picked poses and joint keys copied again right after themselves (Mod+D); the copies' ids. */
export function duplicatePicked(
  move: MoveFile,
  ids: Iterable<string>,
): { move: MoveFile; ids: string[] } {
  const all = [...ids];
  const timing = feelTiming(move);
  const frames = all.flatMap((id) => {
    if (isJointKey(id)) return [timeOfFrame(parseKey(id).at, move, timing)];
    const i = poseOf(id);
    const pose = i === null ? undefined : move.poses[i];
    return pose ? [timeOfFrame(pose.at, move, timing)] : [];
  });
  if (!frames.length) return { move, ids: [] };
  return pastePicked(move, copyPicked(move, all), Math.round(Math.max(...frames)) + 1);
}

/** Copied poses and keys put back with the first at the frame on screen; their new ids. */
export function pastePicked(
  move: MoveFile,
  clip: PickClip,
  frame: number,
  onto?: readonly string[] | ReadonlyMap<string, string>,
): { move: MoveFile; ids: string[] } {
  const keys = clip.keys.length ? pasteKeys(move, clip.keys, frame, onto) : { move, ids: [] };
  if (!clip.poses.length) return keys;
  const added = clip.poses.map(({ offset, pose }) => ({
    ...pose,
    at: writtenFrame(keys.move, Math.round(frame) + offset),
  }));
  const landing = new Set(added.map((p) => p.at));
  const poses = [...keys.move.poses.filter((p) => !landing.has(p.at)), ...added];
  const ids = added.map((_, k) => poseId(poses.length - added.length + k));
  return { move: { ...keys.move, poses }, ids: [...keys.ids, ...ids] };
}
