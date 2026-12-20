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
  inSlope,
  type KeyKind,
  kindOf,
  type MoveFile,
  outSlope,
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
  return slideKeys(move, ids, by);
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

/**
 * Copied keys put back with the first at the frame on screen; their new ids. Keys copied from one
 * joint land `onto` other joints when given (each gets them).
 */
export function pasteKeys(
  move: MoveFile,
  clip: KeyClip,
  frame: number,
  onto?: readonly string[],
): { move: MoveFile; ids: KeyId[] } {
  const curves: CurveSet = { ...move.curves };
  const ids: KeyId[] = [];
  const one = new Set(clip.map((k) => k.joint)).size === 1;
  const placed =
    one && onto?.length ? onto.flatMap((joint) => clip.map((k) => ({ ...k, joint }))) : clip;
  for (const { joint, ch, offset, key } of placed) {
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

/** The channels whose value differs from the part's rest pose (what K keys besides the tool's). */
export function changedChannels(
  values: Record<KeyedChannel, number>,
  rest: Record<KeyedChannel, number>,
): KeyedChannel[] {
  return KEYED_CHANNELS.filter((ch) => {
    const d =
      ch === "rotate" || ch.startsWith("shear")
        ? wrapDeg(values[ch] - rest[ch])
        : values[ch] - rest[ch];
    return Math.abs(d) > (ch.startsWith("scale") ? 1e-3 : 0.05);
  });
}

/** A fine channel as it plays: its keys on screen frames, anchored to the poses either side. */
function playedKeys(move: MoveFile, keys: readonly CurveKey[]): CurveKey[] {
  const timing = feelTiming(move);
  const timed = sortKeys(keys.map((k) => atScreen(k, timeOfFrame(k[0], move, timing))));
  return anchored(
    timed,
    timing.poses.map((p) => p.at),
  );
}

const atScreen = (k: CurveKey, f: number) => {
  const out = [...k] as CurveKey;
  out[0] = f;
  return out;
};

/** How far a channel's played change may move and still count as the same. */
const SAME: Record<CurveChannel, number> = {
  rotate: 0.05,
  x: 0.05,
  y: 0.05,
  scaleX: 5e-4,
  scaleY: 5e-4,
  shearX: 0.05,
  shearY: 0.05,
};

/**
 * Clean up: the move without keys that change nothing (taking one out plays the same, frame by
 * frame), and how many went.
 */
export function cleanKeys(move: MoveFile): { move: MoveFile; removed: number } {
  const end = Math.ceil(feelTiming(move).length);
  const played = (keys: readonly CurveKey[]) => {
    const p = playedKeys(move, keys);
    const out: number[] = [];
    for (let f = 0; f <= end; f += 0.5) out.push(fineValue(p, f));
    return out;
  };
  let removed = 0;
  const curves: CurveSet = {};
  for (const [joint, chans] of Object.entries(move.curves ?? {})) {
    const kept: Partial<Record<CurveChannel, CurveKey[]>> = {};
    for (const [ch, list] of Object.entries(chans) as [CurveChannel, CurveKey[] | undefined][]) {
      let keys = sortKeys(list ?? []);
      const want = played(keys);
      for (let i = keys.length - 1; i >= 0; i--) {
        const without = keys.filter((_, k) => k !== i);
        const now = played(without);
        if (now.every((v, f) => Math.abs(v - (want[f] ?? 0)) <= SAME[ch])) {
          keys = without;
          removed++;
        }
      }
      if (keys.some((k) => k[1] !== 0)) kept[ch] = keys;
      else removed += keys.length;
    }
    curves[joint] = kept;
  }
  return { move: withCurves(move, curves), removed };
}

/**
 * These keys slid `by` frames on screen; their new ids. `later` brings every later key on their
 * joints along, `wrap` (a loop's length) brings keys past the end round to the start, and `copy`
 * leaves the keys where they were and slides copies.
 */
export function slideKeys(
  move: MoveFile,
  ids: Iterable<KeyId>,
  by: number,
  opts: { later?: boolean; wrap?: number; copy?: boolean } = {},
): { move: MoveFile; ids: KeyId[] } {
  const timing = feelTiming(move);
  const picked = [...ids];
  const going = new Set(picked);
  if (opts.later) {
    const from = new Map<string, number>();
    for (const id of picked) {
      const { joint, ch, at } = parseKey(id);
      const f = Math.round(timeOfFrame(at, move, timing));
      from.set(joint, Math.min(from.get(joint) ?? f, f));
      going.add(keyId(joint, ch, at));
    }
    for (const [joint, f] of from)
      for (const k of ownKeys(move, joint)) if (k.frame >= f) going.add(k.id);
  }
  const moved: KeyId[] = [];
  const next = editKeys(move, going, (joint, ch, keys, at) => {
    const slid = keys.filter((k) => at.has(k[0]));
    const out = opts.copy ? [...keys] : keys.filter((k) => !at.has(k[0]));
    for (const k of slid) {
      let to = Math.round(timeOfFrame(k[0], move, timing)) + by;
      if (opts.wrap && opts.wrap > 0) to = ((to % opts.wrap) + opts.wrap) % opts.wrap;
      const written = writtenFrame(move, Math.max(0, to));
      out.push(atScreen(k, written));
      moved.push(keyId(joint, ch, written));
    }
    return out;
  });
  return { move: next, ids: moved };
}

/** These keys' timing stretched (`factor` over 1) or squashed about a frame on screen; their ids. */
export function scaleKeys(
  move: MoveFile,
  ids: Iterable<KeyId>,
  pivot: number,
  factor: number,
): { move: MoveFile; ids: KeyId[] } {
  const timing = feelTiming(move);
  const moved: KeyId[] = [];
  const next = editKeys(move, ids, (joint, ch, keys, at) => {
    const out = keys.filter((k) => !at.has(k[0]));
    for (const k of keys.filter((k) => at.has(k[0]))) {
      const f = timeOfFrame(k[0], move, timing);
      const to = Math.max(0, Math.round(pivot + (f - pivot) * factor));
      const written = writtenFrame(move, to);
      out.push(atScreen(k, written));
      moved.push(keyId(joint, ch, written));
    }
    return out;
  });
  return { move: next, ids: moved };
}

/** These keys' values moved by `by` (each channel in its own units). */
export function nudgeKeyValues(
  move: MoveFile,
  ids: Iterable<KeyId>,
  by: (ch: CurveChannel) => number,
): MoveFile {
  return editKeys(move, ids, (_j, ch, keys, at) =>
    keys.map((k) => {
      if (!at.has(k[0])) return k;
      const out = [...k] as CurveKey;
      out[1] = round(k[1] + by(ch), ch);
      return out;
    }),
  );
}

/**
 * One fine channel for the curve view: its keys on screen frames (anchors at poses included, so
 * every bend can be shaped), and how the change plays, sampled `step` frames apart.
 */
export function channelCurve(
  move: MoveFile,
  joint: string,
  ch: CurveChannel,
  step = 0.5,
): {
  keys: { id: KeyId | null; frame: number; value: number; in: number; out: number }[];
  line: [number, number][];
} {
  const own = new Set(ownKeys(move, joint).map((k) => k.at));
  const timing = feelTiming(move);
  const written = sortKeys(move.curves?.[joint]?.[ch] ?? []);
  const played = playedKeys(move, written);
  const byScreen = new Map(written.map((k) => [timeOfFrame(k[0], move, timing), k[0]]));
  const keys = played.map((k, i) => {
    const at = byScreen.get(k[0]);
    return {
      id: at !== undefined && own.has(at) ? keyId(joint, ch, at) : null,
      frame: k[0],
      value: k[1],
      in: inSlope(played, i),
      out: outSlope(played, i),
    };
  });
  const line: [number, number][] = [];
  const end = Math.ceil(timing.length);
  for (let f = 0; f <= end + 1e-9; f += step) line.push([f, fineValue(played, f)]);
  return { keys, line };
}

/**
 * A key's slopes set (value per frame on screen): it bends the curve through it. A key that only
 * eased back to a pose (an anchor the bake adds) is written so it can hold its slopes.
 */
export function setKeySlopes(
  move: MoveFile,
  joint: string,
  ch: CurveChannel,
  frame: number,
  slopes: { in?: number; out?: number },
): MoveFile {
  const written = writtenFrame(move, frame);
  const keys = sortKeys(move.curves?.[joint]?.[ch] ?? []);
  const played = playedKeys(move, keys);
  const i = played.findIndex((k) => Math.abs(k[0] - frame) < 1e-6);
  const k = played[i];
  if (!k) return move;
  const s = (v: number) => Math.round(v * 1e4) / 1e4;
  const next: CurveKey = [
    written,
    k[1],
    s(slopes.in ?? inSlope(played, i)),
    s(slopes.out ?? outSlope(played, i)),
  ];
  const chans = { ...move.curves?.[joint], [ch]: sortKeys([...keys, next]) };
  return withCurves(move, { ...move.curves, [joint]: chans });
}

/** Shapes for the gap after a key (the curve view's right-click), or the key itself (Flat). */
export type EasePreset = "easeIn" | "easeOut" | "flat" | "bounce";

/**
 * Each of these keys shaped by a preset: Ease in starts the gap after it slowly, Ease out ends
 * it slowly, Flat levels the key, Bounce lands on the next key and bounces twice before it rests.
 */
export function easeKeys(move: MoveFile, ids: Iterable<KeyId>, preset: EasePreset): MoveFile {
  const timing = feelTiming(move);
  let out = move;
  for (const id of ids) {
    const { joint, ch, at } = parseKey(id);
    const f = timeOfFrame(at, move, timing);
    const { keys } = channelCurve(out, joint, ch);
    const i = keys.findIndex((k) => Math.abs(k.frame - f) < 1e-6);
    const a = keys[i];
    const b = keys[i + 1];
    if (!a) continue;
    if (preset === "flat") {
      out = setKeySlopes(out, joint, ch, a.frame, { in: 0, out: 0 });
      continue;
    }
    if (!b) continue;
    const span = b.frame - a.frame;
    const d = b.value - a.value;
    if (span <= 0) continue;
    if (preset === "easeIn") {
      out = setKeySlopes(out, joint, ch, a.frame, { out: 0 });
      out = setKeySlopes(out, joint, ch, b.frame, { in: (2 * d) / span });
      continue;
    }
    if (preset === "easeOut") {
      out = setKeySlopes(out, joint, ch, a.frame, { out: (2 * d) / span });
      out = setKeySlopes(out, joint, ch, b.frame, { in: 0 });
      continue;
    }
    // Bounce: a fall onto the next key's value, then two ever smaller hops back up and down.
    const v = b.value;
    const at2 = (u: number) => Math.round(a.frame + span * u);
    const marks: [number, number, number, number][] = [];
    const hop = (from: number, to: number, h: number) => {
      const w = to - from;
      return w > 0 ? (4 * h) / w : 0;
    };
    const c1 = at2(0.55);
    const p1 = at2(0.725);
    const c2 = at2(0.9);
    const p2 = at2(0.95);
    const h1 = -0.22 * d;
    const h2 = -0.05 * d;
    const fall = c1 > a.frame ? (2 * d) / (c1 - a.frame) : 0;
    if (c1 > a.frame && c1 < b.frame) marks.push([c1, v, fall, hop(c1, c2, h1)]);
    if (p1 > c1 && p1 < c2) marks.push([p1, v + h1, 0, 0]);
    if (c2 > p1 && c2 < b.frame) marks.push([c2, v, -hop(c1, c2, h1), hop(c2, b.frame, h2)]);
    if (p2 > c2 && p2 < b.frame) marks.push([p2, v + h2, 0, 0]);
    const curve = sortKeys(out.curves?.[joint]?.[ch] ?? []);
    const inside = (k: CurveKey) => {
      const s = timeOfFrame(k[0], out, timing);
      return s > a.frame + 1e-6 && s < b.frame - 1e-6;
    };
    const s = (n: number) => Math.round(n * 1e4) / 1e4;
    const added = marks.map(
      ([fr, val, i1, o1]): CurveKey => [writtenFrame(out, fr), round(val, ch), s(i1), s(o1)],
    );
    out = withCurves(out, {
      ...out.curves,
      [joint]: {
        ...out.curves?.[joint],
        [ch]: sortKeys([...curve.filter((k) => !inside(k)), ...added]),
      },
    });
    // It lands on the next key coming back down from the last hop (or from the fall).
    const contacts = marks.filter((m) => m[1] === v);
    const last = contacts[contacts.length - 1];
    out = setKeySlopes(out, joint, ch, a.frame, { out: 0 });
    out = setKeySlopes(out, joint, ch, b.frame, { in: last ? -last[3] : fall });
  }
  return out;
}
