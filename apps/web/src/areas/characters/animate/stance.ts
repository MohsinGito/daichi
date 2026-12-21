import {
  type BodyFile,
  type BuiltBody,
  buildBody,
  type JointChange,
  type Pt,
  Rig,
  wrapDeg,
} from "@daichi/runtime/rig";
import type { JointEdit } from "../moves/JointGizmo";
import type { KeyedChannel } from "../moves/keying";

/**
 * The default pose (doc 19): each joint's turn and shift over the drawn pose, `stance` in
 * `body.json`. Every move starts from it. These turn the stage tools' wanted local values into it.
 */

const RAD = Math.PI / 180;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** A joint's local values in the default pose. */
export function setupValues(built: BuiltBody, name: string): Record<KeyedChannel, number> | null {
  const j = built.rig.joints[built.joint(name)];
  if (!j) return null;
  const { rotate, x, y, scaleX, scaleY, shearX, shearY } = j;
  return { rotate, x, y, scaleX, scaleY, shearX, shearY };
}

/** A shift in a joint's parent frame, as the rig-space stance shift that makes it. */
function toStance(built: BuiltBody, joint: number, dx: number, dy: number): [number, number] {
  const parent = built.rig.joints[joint]?.parent ?? -1;
  const a = (parent >= 0 ? (built.drawn[parent]?.angle ?? 0) : 0) * RAD;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Size and slant asked for, as they are kept (size 1 and slant 0 are left out). */
type Shape = Partial<Pick<JointChange, "scaleX" | "scaleY" | "shearX" | "shearY">>;

function change(
  stance: Record<string, JointChange>,
  name: string,
  turn: number,
  shift: [number, number],
  shape: Shape = {},
) {
  const s = stance[name] ?? {};
  const rotate = r1((s.rotate ?? 0) + turn);
  const x = r1((s.x ?? 0) + shift[0]);
  const y = r1((s.y ?? 0) + shift[1]);
  const scaleX = r3(shape.scaleX ?? s.scaleX ?? 1);
  const scaleY = r3(shape.scaleY ?? s.scaleY ?? 1);
  const shearX = r1(shape.shearX ?? s.shearX ?? 0);
  const shearY = r1(shape.shearY ?? s.shearY ?? 0);
  const next: JointChange = {
    ...(rotate ? { rotate } : {}),
    ...(x ? { x } : {}),
    ...(y ? { y } : {}),
    ...(scaleX !== 1 ? { scaleX } : {}),
    ...(scaleY !== 1 ? { scaleY } : {}),
    ...(shearX ? { shearX } : {}),
    ...(shearY ? { shearY } : {}),
  };
  if (Object.keys(next).length) stance[name] = next;
  else delete stance[name];
}

/** The body standing in its default pose. */
export function posed(built: BuiltBody): Rig {
  const rig = new Rig(built.rig);
  rig.update(0, "off");
  return rig;
}

/**
 * The body with joints turned or shifted in the default pose to the wanted local values. With
 * `keepChildren`, the joints hanging from them keep where they are on screen (their art too).
 */
export function withStance(
  body: BodyFile,
  built: BuiltBody,
  edits: JointEdit[],
  keepChildren: boolean,
): BodyFile {
  const stance = { ...body.stance };
  const edited = new Set<number>();
  for (const e of edits) {
    const i = built.joint(e.joint);
    const j = built.rig.joints[i];
    if (!j) continue;
    edited.add(i);
    const turn = e.want.rotate === undefined ? 0 : e.want.rotate - j.rotate;
    const shift = toStance(built, i, (e.want.x ?? j.x) - j.x, (e.want.y ?? j.y) - j.y);
    const { scaleX, scaleY, shearX, shearY } = e.want;
    change(stance, e.joint, turn, shift, {
      ...(scaleX !== undefined ? { scaleX } : {}),
      ...(scaleY !== undefined ? { scaleY } : {}),
      ...(shearX !== undefined ? { shearX } : {}),
      ...(shearY !== undefined ? { shearY } : {}),
    });
  }
  const next: BodyFile = { ...body, stance };
  if (!keepChildren || !edited.size) return next;

  // Children stay put: each one's new local values put it back where it was.
  const before = posed(built);
  let after: BuiltBody;
  try {
    after = buildBody(next);
  } catch {
    return next;
  }
  const now = posed(after);
  after.rig.joints.forEach((c, k) => {
    if (!edited.has(c.parent) || edited.has(k)) return;
    const o = c.parent * 6;
    const w = now.world;
    const [a, b, cc, d, tx, ty] = [w[o], w[o + 1], w[o + 2], w[o + 3], w[o + 4], w[o + 5]].map(
      (v) => v ?? 0,
    ) as [number, number, number, number, number, number];
    const det = a * d - b * cc || 1;
    const [ox, oy] = before.origin(k);
    const lx = (d * (ox - tx) - b * (oy - ty)) / det;
    const ly = (-cc * (ox - tx) + a * (oy - ty)) / det;
    const ownTurn = c.inherit === "onlyTranslation" || c.inherit === "noRotationOrReflection";
    const turn = ownTurn ? 0 : wrapDeg(before.angle(k) - now.angle(c.parent) - c.rotate);
    change(stance, c.name, turn, toStance(built, k, lx - c.x, ly - c.y));
  });
  return { ...body, stance };
}

/** The body with a joint back in its drawn pose (no default turn or shift). */
export function clearStance(body: BodyFile, name: string): BodyFile {
  const { [name]: _gone, ...rest } = body.stance ?? {};
  const { stance: _s, ...base } = body;
  return Object.keys(rest).length ? { ...base, stance: rest } : base;
}

/**
 * The body with the edited joints' bones turned or shifted in the drawing (`at`, `tip`), so only
 * the bone moves: the pictures and the joints below stay where they are drawn. The wanted local
 * values are measured as Turn and Shift measure them.
 */
export function moveBones(body: BodyFile, built: BuiltBody, edits: JointEdit[]): BodyFile {
  const r = (v: number) => Math.round(v * 10) / 10;
  let joints = body.joints;
  for (const e of edits) {
    const i = built.joint(e.joint);
    const j = built.rig.joints[i];
    const own = joints.find((x) => x.name === e.joint);
    if (!j || !own) continue;
    // A shift in the parent's frame, as a move on the drawing (y down).
    const [sx, sy] = toStance(built, i, (e.want.x ?? j.x) - j.x, (e.want.y ?? j.y) - j.y);
    const at: Pt = [r(own.at[0] + sx), r(own.at[1] - sy)];
    // A turn swings the bone's end around where it bends (y down turns the other way).
    const end = own.tip ?? joints.find((c) => c.parent === e.joint)?.at;
    const turn = ((e.want.rotate ?? j.rotate) - j.rotate) * RAD;
    let tip: Pt | undefined;
    if (end) {
      const dx = end[0] - own.at[0];
      const dy = end[1] - own.at[1];
      const c = Math.cos(-turn);
      const s = Math.sin(-turn);
      tip = [r(at[0] + dx * c - dy * s), r(at[1] + dx * s + dy * c)];
    }
    const moved = turn !== 0 || own.tip ? { ...own, at, ...(tip ? { tip } : {}) } : { ...own, at };
    joints = joints.map((x) => (x.name === e.joint ? moved : x));
  }
  return { ...body, joints };
}
