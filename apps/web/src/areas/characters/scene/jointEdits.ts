import type { BodyFile } from "@daichi/runtime/rig";
import {
  deleteJoint,
  pieceJoint,
  type Remap,
  type Rigging as RigNames,
  remapBody,
  renameJoint,
} from "@daichi/runtime/tools/anim";
import { duplicatePieces, partName, type Scene, withChange } from "./scene";

/**
 * Joint edits in Build (make, rename, copy, delete, re-hang, split): each takes the character's
 * files and gives them back changed, with the joint's name changed everywhere it appears (the
 * body, the scene and every move), so the files never disagree.
 */

type Joint = BodyFile["joints"][number];
type Pt = [number, number];

/** The files a joint edit can change. `moves` by move name; only changed moves come back new. */
export type Rigging = RigNames<Scene>;

export { deleteJoint, renameJoint };

/** A joint name body.json accepts (`hand.r`, `tail_2`) from what was typed, not yet taken. */
export function jointName(typed: string, taken: Iterable<string>): string {
  const base =
    typed
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.]+/g, "_")
      .split(".")
      .map((s) => s.replace(/^_+|_+$/g, ""))
      .filter(Boolean)
      .join(".")
      .replace(/^[^a-z]+/, "") || "joint";
  const names = new Set(taken);
  if (!names.has(base)) return base;
  for (let n = 2; ; n++) if (!names.has(`${base}_${n}`)) return `${base}_${n}`;
}

/**
 * Every joint whose name has `find` in it, renamed with `replace` in its place (`arm_l_` to
 * `arm_left_`), everywhere each name appears; and the renames made, old to new. A new name that
 * is taken gets a number.
 */
export function renameMatches(
  r: Rigging,
  find: string,
  replace: string,
  template?: Parameters<typeof renameJoint>[3],
): { rigging: Rigging; renamed: [string, string][] } {
  const word = find.trim().toLowerCase();
  if (!word) return { rigging: r, renamed: [] };
  const renamed: [string, string][] = [];
  let out = r;
  for (const from of r.body.joints.map((j) => j.name)) {
    if (!from.includes(word)) continue;
    const taken = out.body.joints.map((j) => j.name).filter((n) => n !== from);
    const to = jointName(from.split(word).join(replace.trim().toLowerCase()), taken);
    if (to === from) continue;
    out = renameJoint(out, from, to, template);
    renamed.push([from, to]);
  }
  return { rigging: out, renamed };
}

/** The joint and every joint below it, in list order. */
export function subtree(joints: Joint[], name: string): string[] {
  const out = new Set([name]);
  for (const j of joints) if (j.parent && out.has(j.parent)) out.add(j.name);
  return joints.filter((j) => out.has(j.name)).map((j) => j.name);
}

/** Where a joint's bone ends: its tip, else its first child, else nowhere (a point). */
export function boneEnd(joints: Joint[], name: string): Pt | null {
  const j = joints.find((x) => x.name === name);
  if (!j) return null;
  if (j.tip) return j.tip;
  return joints.find((c) => c.parent === name)?.at ?? null;
}

/** A new joint at the end of the list (its parent is already above it), in its parent's colour. */
export function addJoint(body: BodyFile, joint: Joint): BodyFile {
  const color = joint.color ?? body.joints.find((j) => j.name === joint.parent)?.color;
  return { ...body, joints: [...body.joints, color ? { ...joint, color } : joint] };
}

/** Makes pieces move with `joint`, in the scene and the body. */
export function attachPieces(r: Rigging, pieces: string[], joint: string): Rigging {
  const on = new Set(pieces);
  const body: BodyFile = {
    ...r.body,
    pieces: r.body.pieces.map((p) => {
      if (!on.has(p.name)) return p;
      const { to: _to, ...rest } = p;
      return { ...rest, joint };
    }),
  };
  const scene = r.scene
    ? {
        ...r.scene,
        pieces: r.scene.pieces.map((p) => (on.has(p.name) ? { ...p, joint } : p)),
      }
    : null;
  return { ...r, body, scene };
}

/**
 * Copies a joint, the joints below it and the pieces on them (`_copy` names), in the same place.
 * Bendy pieces' weights point at the copies. Returns the files and the copy of `name`.
 */
export function duplicateJoint(r: Rigging, name: string): { rig: Rigging; copy: string } | null {
  const joints = r.body.joints;
  if (!joints.some((j) => j.name === name)) return null;
  const names = subtree(joints, name);
  const taken = joints.map((j) => j.name);
  const map = new Map<string, string>();
  for (const n of names) {
    const c = jointName(`${n}_copy`, taken);
    taken.push(c);
    map.set(n, c);
  }
  const nm: Remap = (n) => map.get(n) ?? n;
  const copies = joints
    .filter((j) => map.has(j.name))
    .map((j) =>
      withChange(j, {
        name: nm(j.name) ?? j.name,
        parent: j.parent && (nm(j.parent) ?? undefined),
      }),
    );
  const stance = { ...(r.body.stance ?? {}) };
  for (const [from, to] of map) {
    const s = r.body.stance?.[from];
    if (s) stance[to] = s;
  }

  // The pieces on those joints, copied just in front of their originals.
  const effective = (p: string) =>
    (r.scene ? pieceJoint(r.body, r.scene, p) : undefined) ??
    r.body.pieces.find((b) => b.name === p)?.joint;
  const pieceNames = [
    ...new Set([
      ...(r.scene?.pieces ?? []).map((p) => p.name),
      ...r.body.pieces.map((p) => p.name),
    ]),
  ];
  const on = pieceNames.filter((p) => {
    const j = effective(p);
    return j !== undefined && map.has(j);
  });
  const pieceCopy = new Map<string, string>();
  let scene = r.scene;
  if (scene) {
    const inScene = scene.pieces.filter((p) => on.includes(p.name)).map((p) => p.name);
    const d = duplicatePieces(scene, inScene, effective, pieceNames);
    const original = new Map<string, string>();
    inScene.forEach((p, i) => {
      const c = d.added[i];
      if (!c) return;
      pieceCopy.set(p, c);
      original.set(c, p);
    });
    scene = {
      ...d.scene,
      pieces: d.scene.pieces.map((p) => {
        const from = original.get(p.name);
        const j = from ? effective(from) : undefined;
        return j ? { ...p, joint: nm(j) ?? j } : p;
      }),
    };
  }
  const pieceTaken = [...pieceNames, ...pieceCopy.values()];
  const bodyPieces: BodyFile["pieces"] = [];
  for (const p of r.body.pieces) {
    bodyPieces.push(p);
    if (!on.includes(p.name)) continue;
    let c = pieceCopy.get(p.name);
    if (!c) {
      c = partName(`${p.name}_copy`, pieceTaken);
      pieceTaken.push(c);
      pieceCopy.set(p.name, c);
    }
    const moved = remapBody({ ...r.body, pieces: [p] }, nm, nm).pieces[0];
    if (moved) bodyPieces.push({ ...moved, name: c });
  }
  const body: BodyFile = { ...r.body, joints: [...joints, ...copies], pieces: bodyPieces };
  if (Object.keys(stance).length) body.stance = stance;
  return { rig: { ...r, body, scene }, copy: map.get(name) ?? name };
}

/**
 * Hangs a joint from another (`undefined`: from nothing, a root). The list is reordered so a
 * parent always comes before its children. Null when that would make a loop.
 */
export function setParent(
  body: BodyFile,
  name: string,
  parent: string | undefined,
): BodyFile | null {
  const joints = body.joints;
  const j = joints.find((x) => x.name === name);
  if (!j) return null;
  if (parent !== undefined && !joints.some((x) => x.name === parent)) return null;
  const under = subtree(joints, name);
  if (parent !== undefined && under.includes(parent)) return null;
  if (j.parent === parent) return body;
  const moved = withChange(j, { parent });
  let next = joints.map((x) => (x.name === name ? moved : x));
  const at = (n: string) => next.findIndex((x) => x.name === n);
  if (parent !== undefined && at(parent) > at(name)) {
    const branch = next.filter((x) => under.includes(x.name));
    const rest = next.filter((x) => !under.includes(x.name));
    const p = rest.findIndex((x) => x.name === parent);
    next = [...rest.slice(0, p + 1), ...branch, ...rest.slice(p + 1)];
  }
  return { ...body, joints: next };
}

/**
 * Moves a joint's tip; with `children`, every joint below it moves by as much (a longer bone
 * pushes the rest of the chain along).
 */
export function moveTip(body: BodyFile, name: string, tip: Pt, children: boolean): BodyFile {
  const was = boneEnd(body.joints, name) ?? body.joints.find((j) => j.name === name)?.at;
  if (!was) return body;
  const d: Pt = [tip[0] - was[0], tip[1] - was[1]];
  const below = new Set(children ? subtree(body.joints, name).slice(1) : []);
  const shift = (p: Pt): Pt => [Math.round(p[0] + d[0]), Math.round(p[1] + d[1])];
  return {
    ...body,
    joints: body.joints.map((j) => {
      if (j.name === name) return { ...j, tip };
      if (!below.has(j.name)) return j;
      return withChange(j, { at: shift(j.at), tip: j.tip ? shift(j.tip) : undefined });
    }),
  };
}

/**
 * Splits a joint into a chain of `count` (2–8) along its bone: even lengths, or each shorter than
 * the one before (`shrink`, for tails and hair). The pieces stay on the first; its children hang
 * from the last; bendy pieces bend over the whole chain. A string says why it can't.
 */
export function splitJoint(
  body: BodyFile,
  name: string,
  count: number,
  shrink = false,
): { body: BodyFile; added: string[] } | string {
  const joints = body.joints;
  const j = joints.find((x) => x.name === name);
  const end = boneEnd(joints, name);
  if (!j || !end || Math.hypot(end[0] - j.at[0], end[1] - j.at[1]) < 2)
    return "This joint has no length to split. Drag its tip out first.";
  const n = Math.max(2, Math.min(8, Math.round(count)));
  const share = Array.from({ length: n }, (_, k) => (shrink ? 0.7 ** k : 1));
  const total = share.reduce((a, b) => a + b, 0);
  const points: Pt[] = [j.at];
  let run = 0;
  for (const s of share) {
    run += s / total;
    points.push([
      Math.round(j.at[0] + (end[0] - j.at[0]) * run),
      Math.round(j.at[1] + (end[1] - j.at[1]) * run),
    ]);
  }
  points[n] = end;
  const dot = name.indexOf(".");
  const [base, side] = dot < 0 ? [name, ""] : [name.slice(0, dot), name.slice(dot)];
  const taken = joints.map((x) => x.name);
  const added: Joint[] = [];
  for (let k = 1; k < n; k++) {
    const c = jointName(`${base}_${k + 1}${side}`, taken);
    taken.push(c);
    added.push({
      name: c,
      parent: added[k - 2]?.name ?? name,
      at: points[k] ?? j.at,
      tip: points[k + 1] ?? end,
      ...(j.color ? { color: j.color } : {}),
    });
  }
  const last = added[added.length - 1]?.name ?? name;
  const chain = added.map((a) => a.name);
  const next: Joint[] = [];
  for (const x of joints) {
    if (x.name === name) {
      next.push({ ...x, tip: points[1] ?? end }, ...added);
    } else next.push(x.parent === name ? { ...x, parent: last } : x);
  }
  return {
    body: {
      ...body,
      joints: next,
      pieces: body.pieces.map((p) => {
        const at = p.bones?.indexOf(name) ?? -1;
        if (!p.bones || at < 0) return p;
        return { ...p, bones: [...p.bones.slice(0, at + 1), ...chain, ...p.bones.slice(at + 1)] };
      }),
    },
    added: chain,
  };
}
