import type { BodyFile, BodyHitbox, BodyMask, BodyPoint, Pt } from "@daichi/runtime/rig";
import type { MoveFile } from "@daichi/runtime/tools/anim";
import { jointName, type Rigging } from "./jointEdits";

/**
 * The rig's extras the game reads (doc 19, engine split), edited in Build: hit boxes (shapes the
 * game tests), masks (a shape the layers from one to another only show inside) and points (a named
 * spot with a direction: a muzzle, a hand-hold). Each moves with its joint; shapes and spots are
 * canvas px, y down.
 */
export type OtherKind = "hitbox" | "mask" | "point";

export type Other =
  | ({ kind: "hitbox" } & BodyHitbox)
  | ({ kind: "mask" } & BodyMask)
  | ({ kind: "point" } & BodyPoint);

const LISTS = { hitbox: "hitboxes", mask: "masks", point: "points" } as const;

/** Every hit box, mask and point, in that order. */
export function othersOf(body: BodyFile): Other[] {
  return [
    ...(body.hitboxes ?? []).map((h): Other => ({ kind: "hitbox", ...h })),
    ...(body.masks ?? []).map((m): Other => ({ kind: "mask", ...m })),
    ...(body.points ?? []).map((p): Other => ({ kind: "point", ...p })),
  ];
}

/** Words for a kind, for menus and the inspector. */
export const OTHER_WORDS: Record<OtherKind, string> = {
  hitbox: "Hit box",
  mask: "Mask",
  point: "Point",
};

/** A name nothing in the rig uses yet (pieces and extras share the game's names). */
function freeName(body: BodyFile, typed: string, except?: string): string {
  const taken = [...body.pieces.map((p) => p.name), ...othersOf(body).map((o) => o.name)];
  return jointName(
    typed,
    taken.filter((n) => n !== except),
  );
}

function strip(o: Other) {
  const { kind: _k, ...rest } = o;
  return rest;
}

/** The body with a new hit box, mask or point (its name made free); and that name. */
export function addOther(body: BodyFile, item: Other): { body: BodyFile; name: string } {
  const name = freeName(body, item.name);
  const key = LISTS[item.kind];
  const list = (body[key] ?? []) as unknown[];
  return { body: { ...body, [key]: [...list, { ...strip(item), name }] }, name };
}

/** Fields of a hit box, mask or point to change (`undefined` takes one away). */
export interface OtherChange {
  name?: string;
  joint?: string;
  polygon?: Pt[];
  at?: Pt;
  rotate?: number | undefined;
  /** A mask's first and last layer. */
  from?: string;
  end?: string | undefined;
}

/** The named extra changed (its kind stays). */
export function updateOther(body: BodyFile, name: string, change: OtherChange): BodyFile {
  const item = othersOf(body).find((o) => o.name === name);
  if (!item) return body;
  const key = LISTS[item.kind];
  const list = (body[key] ?? []) as { name: string }[];
  return {
    ...body,
    [key]: list.map((o) => {
      if (o.name !== name) return o;
      const next: Record<string, unknown> = { ...o, ...change };
      for (const k of Object.keys(change)) if (next[k] === undefined) delete next[k];
      return next;
    }),
  };
}

/** A hit box's bend keys follow it in every move. */
function moveKeys(moves: Rigging["moves"], from: string, to: string | null): Rigging["moves"] {
  return Object.fromEntries(
    Object.entries(moves).map(([n, m]): [string, MoveFile] => {
      const keys = m.deforms?.[from];
      if (!keys) return [n, m];
      const { [from]: _gone, ...rest } = m.deforms ?? {};
      const deforms = to ? { ...rest, [to]: keys } : rest;
      const next: MoveFile = { ...m, deforms };
      if (!Object.keys(deforms).length) delete next.deforms;
      return [n, next];
    }),
  );
}

/** The extra renamed as typed (made valid and free); its bend keys in moves follow. */
export function renameOther(r: Rigging, from: string, typed: string): { rig: Rigging; to: string } {
  const to = freeName(r.body, typed, from);
  if (to === from) return { rig: r, to };
  return {
    rig: {
      ...r,
      body: updateOther(r.body, from, { name: to }),
      moves: moveKeys(r.moves, from, to),
    },
    to,
  };
}

/** The extra taken away, with its bend keys in moves. */
export function removeOther(r: Rigging, name: string): Rigging {
  const item = othersOf(r.body).find((o) => o.name === name);
  if (!item) return r;
  const key = LISTS[item.kind];
  const list = ((r.body[key] ?? []) as { name: string }[]).filter((o) => o.name !== name);
  const body: BodyFile = { ...r.body, [key]: list };
  if (!list.length) delete body[key];
  return { ...r, body, moves: moveKeys(r.moves, name, null) };
}

/** The layers a mask cuts, back to front: from its first layer to its last (draw order). */
export function maskCuts(body: BodyFile, mask: BodyMask): string[] {
  const names = body.pieces.map((p) => p.name);
  const a = names.indexOf(mask.from);
  if (a < 0) return [];
  const b = names.indexOf(mask.end ?? mask.from);
  return names.slice(a, Math.max(a, b) + 1);
}

/** For each layer a mask cuts, the mask's name. */
export function cutBy(body: BodyFile): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of body.masks ?? []) for (const p of maskCuts(body, m)) out.set(p, m.name);
  return out;
}

// ── shapes ────────────────────────────────────────────────────────────────

const tenth = (v: number) => Math.round(v * 10) / 10;

/** Point `i` of a shape moved to `to`. */
export function moveCorner(poly: readonly Pt[], i: number, to: Pt): Pt[] {
  return poly.map((p, k) => (k === i ? [tenth(to[0]), tenth(to[1])] : p));
}

/** A new point on the edge nearest `at` (within `reach` px), or null when none is that near. */
export function addCorner(poly: readonly Pt[], at: Pt, reach: number): Pt[] | null {
  let best = reach;
  let slot = -1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Pt;
    const b = poly[(i + 1) % poly.length] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = dx * dx + dy * dy;
    const t =
      len > 0 ? Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / len)) : 0;
    const d = Math.hypot(at[0] - (a[0] + dx * t), at[1] - (a[1] + dy * t));
    if (d < best) {
      best = d;
      slot = i + 1;
    }
  }
  if (slot < 0) return null;
  return [...poly.slice(0, slot), [tenth(at[0]), tenth(at[1])], ...poly.slice(slot)];
}

/** Point `i` taken away (a shape keeps three); null when it can't go. */
export function removeCorner(poly: readonly Pt[], i: number): Pt[] | null {
  return poly.length > 3 ? poly.filter((_, k) => k !== i) : null;
}

/** A point's direction (degrees, canvas, counter-clockwise from right) toward `to`. */
export function directionTo(at: Pt, to: Pt): number {
  return Math.round((Math.atan2(-(to[1] - at[1]), to[0] - at[0]) * 180) / Math.PI);
}
