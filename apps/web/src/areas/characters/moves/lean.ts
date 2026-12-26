import { CH, CHANNELS, wrapDeg } from "@daichi/runtime/rig";
import { goalsOf, type PoseFile } from "@daichi/runtime/tools/anim";

/**
 * Lean (Spine's Favor): an in-between pose set part way from the pose before (0) to the pose
 * after (1). Each joint that moves takes the blended turn and shift as its goal; pins and hand
 * shapes stay, so planted feet stay planted. Arrays are the poses' solved local channels.
 */
export function leanPose(
  pose: PoseFile,
  names: readonly string[],
  setup: ArrayLike<number>,
  before: ArrayLike<number>,
  after: ArrayLike<number>,
  t: number,
): PoseFile {
  const out: PoseFile = { at: pose.at };
  for (const key of ["role", "spacing", "label", "note"] as const)
    if (pose[key] !== undefined) (out as Record<string, unknown>)[key] = pose[key];
  // Pins and hand shapes are kept; where a hand was led to is now the blend's.
  for (const [name, g] of Object.entries(goalsOf(pose))) {
    const kept = {
      ...(g.pin !== undefined ? { pin: g.pin } : {}),
      ...(g.look !== undefined ? { look: g.look } : {}),
    };
    if (Object.keys(kept).length) out[name] = kept;
  }
  const at = (a: ArrayLike<number>, j: number, c: number) => a[j * CHANNELS + c] ?? 0;
  names.forEach((name, j) => {
    const turn = wrapDeg(
      at(before, j, CH.rotate) +
        wrapDeg(at(after, j, CH.rotate) - at(before, j, CH.rotate)) * t -
        at(setup, j, CH.rotate),
    );
    const shift = (c: number) =>
      at(before, j, c) + (at(after, j, c) - at(before, j, c)) * t - at(setup, j, c);
    const x = shift(CH.x);
    const y = shift(CH.y);
    const goal: { turn?: number; x?: number; y?: number } = {};
    if (Math.abs(turn) > 0.05) goal.turn = Math.round(turn * 10) / 10;
    if (Math.abs(x) > 0.05) goal.x = Math.round(x * 10) / 10;
    if (Math.abs(y) > 0.05) goal.y = Math.round(y * 10) / 10;
    if (Object.keys(goal).length) out[name] = { ...(out[name] as object), ...goal };
  });
  return out;
}

/** Where a pose sits between the poses around it now (0 = before, 1 = after), by its turns. */
export function leanOf(
  current: ArrayLike<number>,
  before: ArrayLike<number>,
  after: ArrayLike<number>,
  joints: number,
): number {
  let best = 0.5;
  let least = Number.POSITIVE_INFINITY;
  for (let s = 0; s <= 100; s++) {
    const t = s / 100;
    let err = 0;
    for (let j = 0; j < joints; j++) {
      const o = j * CHANNELS + CH.rotate;
      const a = before[o] ?? 0;
      const blend = a + wrapDeg((after[o] ?? 0) - a) * t;
      err += wrapDeg((current[o] ?? 0) - blend) ** 2;
    }
    if (err < least) {
      least = err;
      best = t;
    }
  }
  return best;
}
