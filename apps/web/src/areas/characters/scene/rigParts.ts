import type { BodyFile, DangleSettings } from "@daichi/runtime/rig";

/**
 * A joint's rig parts in Build (doc 19, engine split): the handles that reach with it (IK), the
 * follows that copy it or make it copy another, and the dangles that swing it. They are plain
 * entries in `body.json`'s `handles`, `follows` and `dangles`; whatever is set is written as is.
 */

export type Handle = NonNullable<BodyFile["handles"]>[number];
export type Follow = NonNullable<BodyFile["follows"]>[number];
export type Dangle = NonNullable<BodyFile["dangles"]>[number];
export type RigField = "handles" | "follows" | "dangles";
/** Fields to set; undefined takes one out. */
export type RigChange<T> = { [K in keyof T]?: T[K] | undefined };

/** The rig parts on a joint: a handle at it or bending through it, a follow it is in or copies, a
 * dangle that swings it or hangs from it. */
export function rigOn(body: BodyFile, joint: string) {
  return {
    handles: (body.handles ?? []).filter((h) => h.joint === joint || h.chain?.includes(joint)),
    follows: (body.follows ?? []).filter((f) => f.joints.includes(joint) || f.target === joint),
    dangles: (body.dangles ?? []).filter((d) => d.parent === joint || d.bones?.includes(joint)),
  };
}

/** A name not taken by any handle, follow or dangle (`base`, then `base_2`…). */
export function rigName(body: BodyFile, base: string): string {
  const taken = new Set(
    [...(body.handles ?? []), ...(body.follows ?? []), ...(body.dangles ?? [])].map((x) => x.name),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

/** The joints above `joint`, nearest first (the root left out: it never bends to reach). */
export function above(body: BodyFile, joint: string): string[] {
  const parent = new Map(body.joints.map((j) => [j.name, j.parent]));
  const out: string[] = [];
  let at = parent.get(joint);
  while (at && parent.get(at) && !out.includes(at)) {
    out.push(at);
    at = parent.get(at);
  }
  return out;
}

/** The joint and the ones hanging below it in a single line (a tail, a strand). */
export function chainFrom(body: BodyFile, joint: string): string[] {
  const out = [joint];
  for (;;) {
    const last = out[out.length - 1];
    const kids = body.joints.filter((j) => j.parent === last);
    const next = kids[0];
    if (kids.length !== 1 || !next || out.includes(next.name)) return out;
    out.push(next.name);
  }
}

/** A handle at the joint, bending the two joints above it to reach (one when only one is free). */
export function addHandle(body: BodyFile, joint: string): { body: BodyFile; name: string } {
  const name = rigName(body, joint);
  const chain = above(body, joint).slice(0, 2).reverse();
  const handle: Handle = { name, joint, ...(chain.length ? { chain } : {}) };
  return { body: { ...body, handles: [...(body.handles ?? []), handle] }, name };
}

/** The joint copies another's turn: the first joint not below it and not its own parent. */
export function addFollow(body: BodyFile, joint: string): { body: BodyFile; name: string } {
  const below = new Set<string>([joint]);
  for (const j of body.joints) if (j.parent && below.has(j.parent)) below.add(j.name);
  const own = body.joints.find((j) => j.name === joint)?.parent;
  const target =
    body.joints.find((j) => !below.has(j.name) && j.name !== own)?.name ??
    own ??
    body.joints.find((j) => j.name !== joint)?.name ??
    joint;
  const name = rigName(body, `${joint}_follow`);
  const follow: Follow = { name, joints: [joint], target, mix: { rotate: 1 } };
  return { body: { ...body, follows: [...(body.follows ?? []), follow] }, name };
}

/** The joint and the line below it swing on their own (hair by default), from its parent. */
export function addDangle(body: BodyFile, joint: string): { body: BodyFile; name: string } {
  const bones = chainFrom(body, joint);
  const parent = body.joints.find((j) => j.name === joint)?.parent ?? joint;
  const name = rigName(body, `${joint}_dangle`);
  const dangle: Dangle = { name, parent, points: [], bones, preset: "hair" };
  return { body: { ...body, dangles: [...(body.dangles ?? []), dangle] }, name };
}

/** One rig part changed (fields set to undefined are taken out). */
export function updateRig<F extends RigField>(
  body: BodyFile,
  field: F,
  name: string,
  change: RigChange<NonNullable<BodyFile[F]>[number]>,
): BodyFile {
  const list = (body[field] ?? []) as { name: string }[];
  const next = list.map((x) => {
    if (x.name !== name) return x;
    const out: Record<string, unknown> = { ...x, ...change };
    for (const [k, v] of Object.entries(change)) if (v === undefined) delete out[k];
    return out;
  });
  return { ...body, [field]: next };
}

/** One rig part taken out (the list goes when it is empty). */
export function removeRig(body: BodyFile, field: RigField, name: string): BodyFile {
  const left = ((body[field] ?? []) as { name: string }[]).filter((x) => x.name !== name);
  const { [field]: _old, ...rest } = body;
  return left.length ? ({ ...rest, [field]: left } as BodyFile) : (rest as BodyFile);
}

// ── follows ───────────────────────────────────────────────────────────────

/** The amounts a follow copies, grouped the way the screen shows them. */
export const FOLLOW_AMOUNTS = [
  { key: "turn", label: "Turn", parts: ["rotate"] },
  { key: "move", label: "Move", parts: ["x", "y"] },
  { key: "size", label: "Size", parts: ["scaleX", "scaleY", "shearY"] },
] as const;
type AmountPart = (typeof FOLLOW_AMOUNTS)[number]["parts"][number];
const PARTS: AmountPart[] = ["rotate", "x", "y", "scaleX", "scaleY", "shearY"];

/** How much of each amount a follow copies (0..1); a missing one in a per-amount mix is 0. */
export function followAmount(follow: Follow, key: (typeof FOLLOW_AMOUNTS)[number]["key"]): number {
  const mix = follow.mix ?? 1;
  const part = FOLLOW_AMOUNTS.find((a) => a.key === key)?.parts[0] ?? "rotate";
  return typeof mix === "number" ? mix : (mix[part] ?? 0);
}

/** The follow's mix with one group set: one number when every amount is the same. */
export function withFollowAmount(
  follow: Follow,
  key: (typeof FOLLOW_AMOUNTS)[number]["key"],
  value: number,
): Follow["mix"] {
  const mix = follow.mix ?? 1;
  const each: Record<AmountPart, number> = Object.fromEntries(
    PARTS.map((p) => [p, typeof mix === "number" ? mix : (mix[p] ?? 0)]),
  ) as Record<AmountPart, number>;
  for (const p of FOLLOW_AMOUNTS.find((a) => a.key === key)?.parts ?? []) each[p] = value;
  const first = each.rotate;
  if (PARTS.every((p) => each[p] === first)) return first;
  return Object.fromEntries(PARTS.filter((p) => each[p] !== 0).map((p) => [p, each[p]]));
}

// ── dangles ───────────────────────────────────────────────────────────────

/** The six dangle settings, with their screen words and ranges. */
export const DANGLE_SETTINGS: {
  key: keyof DangleSettings;
  label: string;
  about: string;
  min: number;
  max: number;
  step: number;
}[] = [
  {
    key: "inertia",
    label: "Lag",
    about: "How much it trails behind the body",
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    key: "strength",
    label: "Spring",
    about: "How hard it springs back",
    min: 0,
    max: 400,
    step: 5,
  },
  {
    key: "damping",
    label: "Settle",
    about: "How fast the swinging dies down",
    min: 0,
    max: 1,
    step: 0.01,
  },
  { key: "mass", label: "Weight", about: "How heavy it feels", min: 0.1, max: 5, step: 0.1 },
  { key: "gravity", label: "Gravity", about: "How much it droops", min: -5, max: 10, step: 0.1 },
  { key: "wind", label: "Wind", about: "A steady push sideways", min: -10, max: 10, step: 0.1 },
];
