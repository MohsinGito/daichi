import { CH, CHANNELS, type Pt, Rig, wrapDeg } from "@daichi/runtime/rig";
import type { JointEdit } from "./JointGizmo";
import type { KeyedChannel } from "./keying";

/**
 * A joint's numbers measured on the stage instead of from its parent, and the joints below an
 * edited one kept where they are. Shared by the rest pose and moves; the rig is posed as shown.
 */

type Values = Record<KeyedChannel, number>;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The parent's world matrix [a, b, c, d, x, y], or the stage's for the root. */
function parentMatrix(rig: Rig, joint: number): number[] {
  const p = rig.data.joints[joint]?.parent ?? -1;
  if (p < 0) return [1, 0, 0, 1, 0, 0];
  return Array.from(rig.world.subarray(p * 6, p * 6 + 6));
}

/** A stage point in a joint's parent's space (its local x and y). */
function intoParent(rig: Rig, joint: number, at: Pt): Pt {
  const [a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0] = parentMatrix(rig, joint);
  const det = a * d - b * c || 1;
  const x = at[0] - tx;
  const y = at[1] - ty;
  return [(d * x - b * y) / det, (-c * x + a * y) / det];
}

/** Turns seen through a mirrored parent go the other way. */
function turnSign(rig: Rig, joint: number): number {
  const [a = 1, b = 0, c = 0, d = 1] = parentMatrix(rig, joint);
  return a * d - b * c < 0 ? -1 : 1;
}

/** Where a joint is on the stage and which way it points (pixels from the feet, y up). */
export function worldValues(rig: Rig, joint: number): { rotate: number; x: number; y: number } {
  const [x, y] = rig.origin(joint);
  return { rotate: r1(rig.angle(joint)), x: r1(x), y: r1(y) };
}

/** Stage values asked for (turn, place) as the joint's own local ones. */
export function fromWorld(
  rig: Rig,
  joint: number,
  values: Values,
  want: { rotate?: number; x?: number; y?: number },
): Partial<Values> {
  const out: Partial<Values> = {};
  if (want.rotate !== undefined)
    out.rotate = r1(values.rotate + turnSign(rig, joint) * wrapDeg(want.rotate - rig.angle(joint)));
  if (want.x !== undefined || want.y !== undefined) {
    const [ox, oy] = rig.origin(joint);
    const [x, y] = intoParent(rig, joint, [want.x ?? ox, want.y ?? oy]);
    out.x = r1(x);
    out.y = r1(y);
  }
  return out;
}

/**
 * Edits for the joints hanging straight from the edited ones (and not edited themselves), so they
 * stay where they are on the stage: each gets the turn and place that puts it back.
 */
export function keepChildren(
  rig: Rig,
  edits: JointEdit[],
  valuesOf: (joint: string) => Values | null,
): JointEdit[] {
  const joints = rig.data.joints;
  const index = new Map(joints.map((j, i) => [j.name, i]));
  const edited = new Set(edits.map((e) => index.get(e.joint) ?? -1));
  // The rig as it will be: the edits on top of what is shown now.
  const after = new Rig(rig.data);
  after.x = rig.x;
  after.y = rig.y;
  after.scaleX = rig.scaleX;
  after.scaleY = rig.scaleY;
  after.local.set(rig.local);
  after.reachState.set(rig.reachState);
  after.followMix.set(rig.followMix);
  after.pathState.set(rig.pathState);
  for (const e of edits) {
    const i = index.get(e.joint) ?? -1;
    if (i < 0) continue;
    for (const [ch, v] of Object.entries(e.want) as [KeyedChannel, number][])
      after.local[i * CHANNELS + CH[ch]] = v;
  }
  after.update(0, "off");
  const out: JointEdit[] = [];
  joints.forEach((j, k) => {
    if (!edited.has(j.parent) || edited.has(k)) return;
    const v = valuesOf(j.name);
    if (!v) return;
    const [x, y] = intoParent(after, k, rig.origin(k));
    const turn = turnSign(after, k) * wrapDeg(rig.angle(k) - after.angle(k));
    out.push({ joint: j.name, want: { rotate: r1(v.rotate + turn), x: r1(x), y: r1(y) } });
  });
  return out;
}
