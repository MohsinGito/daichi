import {
  anchored,
  type BakedMove,
  type BuiltBody,
  CH,
  CHANNELS,
  type CurveChannel,
  type CurveKey,
  type CurveSet,
  feelTiming,
  fineValue,
  type KeyKind,
  kindOf,
  type MoveFile,
  sortKeys,
  timeOfFrame,
  withKind,
  wrapDeg,
} from "@mosim/runtime/rig";

/**
 * Keying a joint at a frame (doc 19, Animate): pick a part, turn, move, size or shear it, and the move
 * keeps that change at the frame on screen. Changes are written as fine curve keys (`move.curves`,
 * a change on top of the poses), easing back to nothing at the poses either side, so a tweak at
 * one frame stays at that frame.
 */

/** The channels a part can be keyed on from the stage and the inspector. */
export const KEYED_CHANNELS = ["rotate", "x", "y", "scaleX", "scaleY", "shearX", "shearY"] as const;
export type KeyedChannel = (typeof KEYED_CHANNELS)[number];

const INDEX: Record<CurveChannel, number> = {
  rotate: CH.rotate,
  x: CH.x,
  y: CH.y,
  scaleX: CH.scaleX,
  scaleY: CH.scaleY,
  shearX: CH.shearX,
  shearY: CH.shearY,
};

const round = (v: number, ch: CurveChannel) =>
  ch.startsWith("scale") ? Math.round(v * 1000) / 1000 : Math.round(v * 10) / 10;

/** A curve set without empty channels or joints. */
function clean(set: CurveSet): CurveSet {
  const out: CurveSet = {};
  for (const [joint, chans] of Object.entries(set)) {
    const kept: Partial<Record<CurveChannel, CurveKey[]>> = {};
    for (const [ch, keys] of Object.entries(chans) as [CurveChannel, CurveKey[] | undefined][]) {
      if (keys?.length) kept[ch] = keys;
    }
    if (Object.keys(kept).length) out[joint] = kept;
  }
  return out;
}

/** The move with these fine curves (none: the field goes). */
function withCurves(move: MoveFile, curves: CurveSet): MoveFile {
  const tidy = clean(curves);
  const { curves: _old, ...rest } = move;
  return Object.keys(tidy).length ? { ...rest, curves: tidy } : rest;
}

/** The written frame (before feel retiming) for a frame on screen. */
export function writtenFrame(move: MoveFile, t: number): number {
  const timing = feelTiming(move);
  const toTimed = (f: number) => timeOfFrame(f, move, timing);
  if (Math.abs(toTimed(t) - t) < 1e-6) return t;
  let lo = 0;
  let hi = Math.max(1, move.length * 4);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (toTimed(mid) < t) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 100) / 100;
}

/** A joint's local channels at a frame on screen, as the move plays them. */
export function jointValues(
  baked: BakedMove,
  built: BuiltBody,
  joint: string,
  frame: number,
): Record<KeyedChannel, number> | null {
  const j = built.joint(joint);
  const local = baked.locals[Math.max(0, Math.min(baked.locals.length - 1, Math.round(frame)))];
  if (j < 0 || !local) return null;
  const at = (ch: KeyedChannel) => local[j * CHANNELS + INDEX[ch]] ?? 0;
  return {
    rotate: at("rotate"),
    x: at("x"),
    y: at("y"),
    scaleX: at("scaleX"),
    scaleY: at("scaleY"),
    shearX: at("shearX"),
    shearY: at("shearY"),
  };
}

/**
 * A zero key on a pose's frame is an anchor: keying a part adds them so the change eases back to
 * the poses either side. They are part of the curve but not keys the user made.
 */
function anchorAt(move: MoveFile): (key: CurveKey) => boolean {
  const poses = new Set(move.poses.map((p) => p.at));
  return (key) => key[1] === 0 && poses.has(key[0]);
}

/** Frames on screen where the joint has its own keys. */
export function jointKeyFrames(move: MoveFile, joint: string): Set<number> {
  return new Set(ownKeys(move, joint).map((k) => k.frame));
}

/** A key on the timeline: its joint, channel and written frame (`joint|channel|frame`). */
export type KeyId = string;

export const keyId = (joint: string, ch: CurveChannel, at: number): KeyId => `${joint}|${ch}|${at}`;

function parseKey(id: KeyId): { joint: string; ch: CurveChannel; at: number } {
  const b = id.lastIndexOf("|");
  const a = id.lastIndexOf("|", b - 1);
  return {
    joint: id.slice(0, a),
    ch: id.slice(a + 1, b) as CurveChannel,
    at: Number(id.slice(b + 1)),
  };
}

/** One of a joint's own keys: where it is written, where it shows, and how it leaves. */
export interface OwnKey {
  id: KeyId;
  joint: string;
  ch: CurveChannel;
  /** Written frame (before feel). */
  at: number;
  /** Whole frame on screen. */
  frame: number;
  value: number;
  kind: KeyKind | "tangent";
}

/** The joint's own keys (the fine layer, without the anchors at poses), in time order. */
export function ownKeys(move: MoveFile, joint: string): OwnKey[] {
  const timing = feelTiming(move);
  const anchor = anchorAt(move);
  const out: OwnKey[] = [];
  for (const [ch, keys] of Object.entries(move.curves?.[joint] ?? {}) as [
    CurveChannel,
    CurveKey[] | undefined,
  ][])
    for (const k of keys ?? [])
      if (!anchor(k))
        out.push({
          id: keyId(joint, ch, k[0]),
          joint,
          ch,
          at: k[0],
          frame: Math.round(timeOfFrame(k[0], move, timing)),
          value: k[1],
          kind: kindOf(k),
        });
  return out.sort((a, b) => a.frame - b.frame);
}

/** Whether the joint has its own key on these channels at the frame on screen, elsewhere, or none. */
export function keyState(
  move: MoveFile,
  joint: string,
  frame: number,
  chans: readonly CurveChannel[],
): "here" | "elsewhere" | "none" {
  const keys = ownKeys(move, joint).filter((k) => chans.includes(k.ch));
  if (keys.some((k) => k.frame === Math.round(frame))) return "here";
  return keys.length ? "elsewhere" : "none";
}

/** Rewrites the fine keys: `edit` gets each joint channel's keys and returns the new ones. */
function editKeys(
  move: MoveFile,
  ids: Iterable<KeyId>,
  edit: (joint: string, ch: CurveChannel, keys: CurveKey[], at: Set<number>) => CurveKey[],
): MoveFile {
  const by = new Map<string, Set<number>>();
  for (const id of ids) {
    const { joint, ch, at } = parseKey(id);
    const k = `${joint}|${ch}`;
    by.set(k, (by.get(k) ?? new Set()).add(at));
  }
  const curves: CurveSet = { ...move.curves };
  for (const [k, at] of by) {
    const { joint, ch } = parseKey(`${k}|0`);
    const chans = { ...curves[joint] };
    const next = sortKeys(edit(joint, ch, chans[ch] ?? [], at));
    // A channel left all zero changes nothing: it goes.
    chans[ch] = next.some((key) => key[1] !== 0) ? next : [];
    curves[joint] = chans;
  }
  return withCurves(move, curves);
}

/** The move without these keys. */
export function deleteKeys(move: MoveFile, ids: Iterable<KeyId>): MoveFile {
  return editKeys(move, ids, (_j, _c, keys, at) => keys.filter((k) => !at.has(k[0])));
}

/** These keys leave by `kind` (smooth, linear or a hold). */
export function setKeyKind(move: MoveFile, ids: Iterable<KeyId>, kind: KeyKind): MoveFile {
  return editKeys(move, ids, (_j, _c, keys, at) =>
    keys.map((k) => (at.has(k[0]) ? withKind(k, kind) : k)),
  );
}

/** These keys slid `by` frames on screen (a key landing on another replaces it); their new ids. */
export function shiftKeys(
  move: MoveFile,
  ids: Iterable<KeyId>,
  by: number,
): { move: MoveFile; ids: KeyId[] } {
  const timing = feelTiming(move);
  const moved: KeyId[] = [];
  const next = editKeys(move, ids, (joint, ch, keys, at) => {
    const going = keys.filter((k) => at.has(k[0]));
    const out = keys.filter((k) => !at.has(k[0]));
    for (const k of going) {
      const to = Math.max(0, Math.round(timeOfFrame(k[0], move, timing)) + by);
      const written = writtenFrame(move, to);
      out.push([written, ...k.slice(1)] as CurveKey);
      moved.push(keyId(joint, ch, written));
    }
    return out;
  });
  return { move: next, ids: moved };
}

/** Copied keys: each one's place, and its frame on screen counted from the first copied. */
export type KeyClip = { joint: string; ch: CurveChannel; offset: number; key: CurveKey }[];

export function copyKeys(move: MoveFile, ids: Iterable<KeyId>): KeyClip {
  const timing = feelTiming(move);
  const out: (KeyClip[number] & { frame: number })[] = [];
  for (const id of ids) {
    const { joint, ch, at } = parseKey(id);
    const key = move.curves?.[joint]?.[ch]?.find((k) => k[0] === at);
    if (key) out.push({ joint, ch, offset: 0, key, frame: timeOfFrame(at, move, timing) });
  }
  const first = Math.min(...out.map((k) => k.frame));
  return out.map(({ frame, ...k }) => ({ ...k, offset: Math.round(frame - first) }));
}

/** Copied keys put back with the first at the frame on screen; their new ids. */
export function pasteKeys(
  move: MoveFile,
  clip: KeyClip,
  frame: number,
): { move: MoveFile; ids: KeyId[] } {
  const curves: CurveSet = { ...move.curves };
  const ids: KeyId[] = [];
  for (const { joint, ch, offset, key } of clip) {
    const written = writtenFrame(move, Math.round(frame) + offset);
    const chans = { ...curves[joint] };
    chans[ch] = sortKeys([...(chans[ch] ?? []), [written, ...key.slice(1)] as CurveKey]);
    curves[joint] = chans;
    ids.push(keyId(joint, ch, written));
  }
  return { move: withCurves(move, curves), ids };
}

/**
 * The move with the joint keyed so its channels read `want` at the frame on screen. Each value is
 * the change still needed on top of what plays there now; a part keyed for the first time eases
 * in from the pose before and out to the pose after.
 */
export function keyJoint(
  move: MoveFile,
  baked: BakedMove,
  built: BuiltBody,
  joint: string,
  frame: number,
  want: Partial<Record<KeyedChannel, number>>,
): MoveFile {
  const now = jointValues(baked, built, joint, frame);
  if (!now) return move;
  const timing = feelTiming(move);
  const toTimed = (f: number) => timeOfFrame(f, move, timing);
  const poseTimes = baked.poses.map((p) => p.at);
  const written = writtenFrame(move, frame);
  const posesWritten = move.poses.map((p) => p.at);
  const chans = { ...move.curves?.[joint] };
  for (const [ch, value] of Object.entries(want) as [KeyedChannel, number][]) {
    const keys = sortKeys(chans[ch] ?? []);
    const timed = sortKeys(keys.map((k) => [toTimed(k[0]), ...k.slice(1)] as CurveKey));
    const had = fineValue(anchored(timed, poseTimes), frame);
    const cur = now[ch];
    let change: number;
    if (ch === "scaleX" || ch === "scaleY") {
      const base = Math.abs(1 + had) > 1e-6 ? cur / (1 + had) : cur;
      change = Math.abs(base) > 1e-6 ? value / base - 1 : had;
    } else {
      change =
        had + (ch === "rotate" || ch.startsWith("shear") ? wrapDeg(value - cur) : value - cur);
    }
    const next = keys.filter((k) => k[0] !== written);
    next.push([written, round(change, ch), "smooth"]);
    if (!keys.some((k) => k[0] < written)) {
      const before = Math.max(-1, ...posesWritten.filter((p) => p < written));
      if (before >= 0) next.push([before, 0, "smooth"]);
    }
    if (!keys.some((k) => k[0] > written)) {
      const after = Math.min(...posesWritten.filter((p) => p > written));
      if (Number.isFinite(after)) next.push([after, 0, "smooth"]);
    }
    chans[ch] = sortKeys(next);
  }
  return withCurves(move, { ...move.curves, [joint]: chans });
}

/** The move without the joint's keys at the frame on screen (a channel left all zero goes). */
export function unkeyJoint(move: MoveFile, joint: string, frame: number): MoveFile {
  const timing = feelTiming(move);
  const chans = { ...move.curves?.[joint] };
  for (const ch of Object.keys(chans) as CurveChannel[]) {
    const keys = (chans[ch] ?? []).filter(
      (k) => Math.round(timeOfFrame(k[0], move, timing)) !== Math.round(frame),
    );
    chans[ch] = keys.some((k) => k[1] !== 0) ? keys : [];
  }
  return withCurves(move, { ...move.curves, [joint]: chans });
}
