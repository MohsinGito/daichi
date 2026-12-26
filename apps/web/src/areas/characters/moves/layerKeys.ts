import { type CurveKey, colorHex, hexColor, keyValue, TINT_SUFFIX } from "@daichi/runtime/rig";
import {
  type ColorKey,
  colorDark,
  colorHeld,
  colorKey,
  type DeformKey,
  feelTiming,
  type LookKey,
  type MoveFile,
  type OrderKey,
  orderChange,
  orderFor,
  timeOfFrame,
} from "@daichi/runtime/tools/anim";
import { writtenFrame } from "./keying";

/**
 * Layers inside a move (doc 19, Animate): a picture swapped at a frame (`looks`), a colour or fade
 * (`colors`), and the draw order (`order`). Each key holds from its frame on (colours blend to the
 * next). Frames here are frames on screen; the file keeps written frames, like the joint keys.
 */

export type LayerKeyKind = "look" | "color" | "order" | "follow" | "path" | "bend";

/** Rig amounts keyed in a move: a follow's mix (0 lets go, 1 copies) or a path's position (0..1). */
export type AmountField = "follows" | "paths";
const FIELD: Record<"follow" | "path", AmountField> = { follow: "follows", path: "paths" };

/** The screen frame of a written one. */
function screen(move: MoveFile, at: number): number {
  return Math.round(timeOfFrame(at, move, feelTiming(move)));
}

/** A move without empty layer fields. */
function tidy(move: MoveFile): MoveFile {
  const out = { ...move };
  for (const field of ["looks", "colors", "follows", "paths", "deforms"] as const) {
    const kept = Object.fromEntries(
      Object.entries(out[field] ?? {}).filter(([, keys]) => keys.length),
    );
    if (Object.keys(kept).length) (out as Record<string, unknown>)[field] = kept;
    else delete out[field];
  }
  if (!out.order?.length) delete out.order;
  return out;
}

/** The look the piece's own key asks for at a frame (null: hidden), or undefined without one. */
export function lookAt(move: MoveFile, piece: string, frame: number): string | null | undefined {
  let found: string | null | undefined;
  for (const [at, look] of [...(move.looks?.[piece] ?? [])].sort((a, b) => a[0] - b[0]))
    if (screen(move, at) <= frame) found = look;
  return found;
}

/** The piece shows `look` (null: hidden) from this frame on. */
export function keyLook(
  move: MoveFile,
  piece: string,
  frame: number,
  look: string | null,
): MoveFile {
  const at = writtenFrame(move, frame);
  const keys = (move.looks?.[piece] ?? []).filter((k) => screen(move, k[0]) !== frame);
  const next: LookKey[] = [...keys, [at, look] as LookKey].sort((a, b) => a[0] - b[0]);
  return tidy({ ...move, looks: { ...move.looks, [piece]: next } });
}

/** The piece's colour at a frame, `#rrggbbaa` (its own keys, else the whole body's, else white). */
export function colorAt(move: MoveFile, piece: string, frame: number): string {
  const list = move.colors?.[piece]?.length ? move.colors[piece] : move.colors?.["*"];
  const keys = [...(list ?? [])].sort((a, b) => a[0] - b[0]);
  const first = keys[0];
  if (!first) return "#ffffffff";
  const rgba = (k: ColorKey) => hexColor(k[1]);
  let i = -1;
  keys.forEach((k, n) => {
    if (screen(move, k[0]) <= frame) i = n;
  });
  const a = keys[Math.max(0, i)] as ColorKey;
  const b = keys[i + 1];
  if (i < 0 || !b || colorHeld(a)) return full(colorHex(rgba(a)));
  const fa = screen(move, a[0]);
  const fb = screen(move, b[0]);
  const u = fb > fa ? (frame - fa) / (fb - fa) : 1;
  const ca = rgba(a);
  const cb = rgba(b);
  return full(colorHex(ca.map((v, k) => v + ((cb[k] ?? v) - v) * u)));
}

/** `#rrggbb` → `#rrggbbff`. */
const full = (hex: string) => (hex.length === 7 ? `${hex}ff` : hex);

/** The piece takes this colour (`#rrggbb` or `#rrggbbaa`) at the frame. */
export function keyColor(move: MoveFile, piece: string, frame: number, hex: string): MoveFile {
  const at = writtenFrame(move, frame);
  const old = move.colors?.[piece] ?? [];
  const here = old.find((k) => screen(move, k[0]) === frame);
  const keys = old.filter((k) => k !== here);
  const value = hex.toLowerCase().endsWith("ff") && hex.length === 9 ? hex.slice(0, 7) : hex;
  const key = colorKey(
    at,
    value,
    here ? colorDark(here) : undefined,
    here ? colorHeld(here) : false,
  );
  const next = [...keys, key].sort((a, b) => a[0] - b[0]);
  return tidy({ ...move, colors: { ...move.colors, [piece]: next } });
}

/** The draw order at a frame, back to front, by piece name (tint masks left out). */
export function orderAt(move: MoveFile, pieces: readonly string[], frame: number): string[] {
  let key: OrderKey | undefined;
  for (const k of [...(move.order ?? [])].sort((a, b) => a.at - b.at))
    if (screen(move, k.at) <= frame) key = k;
  const names = [...pieces];
  const order = key ? orderFor(key, names) : null;
  const list = order ? order.map((i) => names[i] as string) : names;
  return list.filter((n) => !n.endsWith(TINT_SUFFIX));
}

/**
 * The piece one step nearer the front (`1`) or the back (`-1`), or all the way (`"front"`,
 * `"back"`), from this frame on (an order key).
 */
export function keyOrder(
  move: MoveFile,
  pieces: readonly string[],
  piece: string,
  frame: number,
  step: 1 | -1 | "front" | "back",
): MoveFile {
  const now = orderAt(move, pieces, frame);
  const i = now.indexOf(piece);
  if (i < 0) return move;
  const rest = now.filter((n) => n !== piece);
  const to =
    step === "front"
      ? rest.length
      : step === "back"
        ? 0
        : Math.max(0, Math.min(rest.length, i + step));
  if (to === i) return move;
  rest.splice(to, 0, piece);
  const at = writtenFrame(move, frame);
  const key: OrderKey = { at, ...orderChange([...pieces], rest) };
  const keys = (move.order ?? []).filter((k) => screen(move, k.at) !== frame);
  return tidy({ ...move, order: [...keys, key].sort((a, b) => a.at - b.at) });
}

/** A follow's or path's keyed amount at a frame on screen, or undefined without keys. */
export function amountAt(
  move: MoveFile,
  field: AmountField,
  name: string,
  frame: number,
): number | undefined {
  const keys = move[field]?.[name];
  if (!keys?.length) return undefined;
  const onScreen = [...keys]
    .map((k): CurveKey => [screen(move, k[0]), ...k.slice(1)] as CurveKey)
    .sort((a, b) => a[0] - b[0]);
  return keyValue(onScreen, frame);
}

/** The follow or path takes `value` at the frame on screen (a key there is replaced). */
export function keyAmount(
  move: MoveFile,
  field: AmountField,
  name: string,
  frame: number,
  value: number,
): MoveFile {
  const at = writtenFrame(move, frame);
  const keys = (move[field]?.[name] ?? []).filter((k) => screen(move, k[0]) !== frame);
  const next: CurveKey[] = [...keys, [at, value] as CurveKey].sort((a, b) => a[0] - b[0]);
  return tidy({ ...move, [field]: { ...move[field], [name]: next } });
}

/** Whether the follow or path has a key at the frame on screen. */
export function amountKeyedAt(
  move: MoveFile,
  field: AmountField,
  name: string,
  frame: number,
): boolean {
  return (move[field]?.[name] ?? []).some((k) => screen(move, k[0]) === frame);
}

/**
 * The piece's picture bent at a frame on screen: canvas offsets per mesh point, blended from the
 * keys either side (held past the ends), or undefined without bend keys.
 */
export function bendAt(move: MoveFile, piece: string, frame: number): number[] | undefined {
  const keys = [...(move.deforms?.[piece] ?? [])]
    .map(([at, offsets]): DeformKey => [screen(move, at), offsets])
    .sort((a, b) => a[0] - b[0]);
  if (!keys.length) return undefined;
  const n = Math.max(...keys.map((k) => k[1].length));
  const out = new Array<number>(n).fill(0);
  keys.forEach(([, offsets], i) => {
    const w = keyValue(
      keys.map(([f], k): CurveKey => [f, k === i ? 1 : 0]),
      frame,
    );
    if (w) for (let q = 0; q < offsets.length; q++) out[q] = (out[q] ?? 0) + (offsets[q] ?? 0) * w;
  });
  return out;
}

/** The piece's picture bent by `offsets` at the frame on screen (a key there is replaced). */
export function keyBend(move: MoveFile, piece: string, frame: number, offsets: number[]): MoveFile {
  const at = writtenFrame(move, frame);
  const keys = (move.deforms?.[piece] ?? []).filter((k) => screen(move, k[0]) !== frame);
  const round = offsets.map((v) => Math.round(v * 100) / 100);
  const next: DeformKey[] = [...keys, [at, round] as DeformKey].sort((a, b) => a[0] - b[0]);
  return tidy({ ...move, deforms: { ...move.deforms, [piece]: next } });
}

/** Whether the piece has a bend key at the frame on screen. */
export function bendKeyedAt(move: MoveFile, piece: string, frame: number): boolean {
  return (move.deforms?.[piece] ?? []).some((k) => screen(move, k[0]) === frame);
}

/** One layer key on the timeline: what it changes, on which piece ("" for draw order), where. */
export interface LayerKey {
  kind: LayerKeyKind;
  piece: string;
  /** Written frame. */
  at: number;
  /** Frame on screen. */
  frame: number;
  label: string;
}

/**
 * Every layer key in the move, by row: a piece, the draw order (`piece` ""), then each keyed
 * follow, path and bent piece (`id` `follow:<name>`, `path:<name>`, `bend:<piece>`; `piece` is
 * its name).
 */
export function layerRows(move: MoveFile): { id: string; piece: string; keys: LayerKey[] }[] {
  const rows = new Map<string, { piece: string; keys: LayerKey[] }>();
  const add = (k: LayerKey) => {
    const id = ownRow(k.kind) ? `${k.kind}:${k.piece}` : k.piece;
    const row = rows.get(id) ?? { piece: k.piece, keys: [] };
    row.keys.push(k);
    rows.set(id, row);
  };
  for (const [piece, keys] of Object.entries(move.looks ?? {}))
    for (const [at, look] of keys)
      add({ kind: "look", piece, at, frame: screen(move, at), label: look ?? "hidden" });
  for (const [piece, keys] of Object.entries(move.colors ?? {}))
    for (const k of keys)
      add({ kind: "color", piece, at: k[0], frame: screen(move, k[0]), label: k[1] });
  for (const k of move.order ?? [])
    add({ kind: "order", piece: "", at: k.at, frame: screen(move, k.at), label: "draw order" });
  for (const kind of ["follow", "path"] as const)
    for (const [name, keys] of Object.entries(move[FIELD[kind]] ?? {}))
      for (const [at, value] of keys)
        add({ kind, piece: name, at, frame: screen(move, at), label: String(value) });
  for (const [piece, keys] of Object.entries(move.deforms ?? {}))
    for (const [at] of keys)
      add({ kind: "bend", piece, at, frame: screen(move, at), label: "bent here" });
  return [...rows].map(([id, r]) => ({
    id,
    piece: r.piece,
    keys: r.keys.sort((a, b) => a.frame - b.frame),
  }));
}

/** Whether the piece (or the draw order, for "") has a layer key at the frame on screen. */
export function layerKeyedAt(move: MoveFile, piece: string, frame: number): boolean {
  return layerRows(move).some(
    (r) =>
      (r.id === piece || r.id === "") && r.keys.some((k) => k.frame === frame && !ownRow(k.kind)),
  );
}

const isAmount = (kind: LayerKeyKind): kind is "follow" | "path" =>
  kind === "follow" || kind === "path";
/** Keys on a row of their own (not the piece's look/colour row). */
const ownRow = (kind: LayerKeyKind) => isAmount(kind) || kind === "bend";

/** The move without this layer key. */
export function deleteLayerKey(
  move: MoveFile,
  key: Pick<LayerKey, "kind" | "piece" | "at">,
): MoveFile {
  if (isAmount(key.kind)) {
    const field = FIELD[key.kind];
    return tidy({
      ...move,
      [field]: {
        ...move[field],
        [key.piece]: (move[field]?.[key.piece] ?? []).filter((k) => k[0] !== key.at),
      },
    });
  }
  if (key.kind === "bend")
    return tidy({
      ...move,
      deforms: {
        ...move.deforms,
        [key.piece]: (move.deforms?.[key.piece] ?? []).filter((k) => k[0] !== key.at),
      },
    });
  if (key.kind === "order")
    return tidy({ ...move, order: (move.order ?? []).filter((k) => k.at !== key.at) });
  if (key.kind === "look")
    return tidy({
      ...move,
      looks: {
        ...move.looks,
        [key.piece]: (move.looks?.[key.piece] ?? []).filter((k) => k[0] !== key.at),
      },
    });
  return tidy({
    ...move,
    colors: {
      ...move.colors,
      [key.piece]: (move.colors?.[key.piece] ?? []).filter((k) => k[0] !== key.at),
    },
  });
}

/** The piece's look, colour and order keys at the frame, all gone. */
export function unkeyLayer(move: MoveFile, piece: string, frame: number): MoveFile {
  let out = move;
  for (const r of layerRows(move))
    if (r.id === piece || r.id === "")
      for (const k of r.keys)
        if (k.frame === frame && (r.id === piece || k.kind === "order"))
          out = deleteLayerKey(out, k);
  return out;
}

/** A layer key slid to a frame on screen (one landing on another of its kind replaces it). */
export function moveLayerKey(
  move: MoveFile,
  key: Pick<LayerKey, "kind" | "piece" | "at">,
  frame: number,
): MoveFile {
  const to = writtenFrame(move, Math.max(0, frame));
  if (to === key.at) return move;
  if (isAmount(key.kind)) {
    const field = FIELD[key.kind];
    const list = move[field]?.[key.piece] ?? [];
    const k = list.find((o) => o[0] === key.at);
    if (!k) return move;
    const rest = list.filter((o) => o !== k && o[0] !== to);
    const moved = [to, ...k.slice(1)] as CurveKey;
    return tidy({
      ...move,
      [field]: { ...move[field], [key.piece]: [...rest, moved].sort((a, b) => a[0] - b[0]) },
    });
  }
  if (key.kind === "bend") {
    const list = move.deforms?.[key.piece] ?? [];
    const k = list.find((o) => o[0] === key.at);
    if (!k) return move;
    const rest = list.filter((o) => o !== k && o[0] !== to);
    const next: DeformKey[] = [...rest, [to, k[1]] as DeformKey].sort((a, b) => a[0] - b[0]);
    return tidy({ ...move, deforms: { ...move.deforms, [key.piece]: next } });
  }
  if (key.kind === "order") {
    const k = move.order?.find((o) => o.at === key.at);
    if (!k) return move;
    const rest = (move.order ?? []).filter((o) => o !== k && o.at !== to);
    return tidy({ ...move, order: [...rest, { ...k, at: to }].sort((a, b) => a.at - b.at) });
  }
  if (key.kind === "look") {
    const list = move.looks?.[key.piece] ?? [];
    const k = list.find((o) => o[0] === key.at);
    if (!k) return move;
    const rest = list.filter((o) => o !== k && o[0] !== to);
    const next: LookKey[] = [...rest, [to, k[1]] as LookKey].sort((a, b) => a[0] - b[0]);
    return tidy({ ...move, looks: { ...move.looks, [key.piece]: next } });
  }
  const list = move.colors?.[key.piece] ?? [];
  const k = list.find((o) => o[0] === key.at);
  if (!k) return move;
  const rest = list.filter((o) => o !== k && o[0] !== to);
  const moved = colorKey(to, k[1], colorDark(k), colorHeld(k));
  return tidy({
    ...move,
    colors: { ...move.colors, [key.piece]: [...rest, moved].sort((a, b) => a[0] - b[0]) },
  });
}

/**
 * Adjust (the timeline toggle) on colour: each of these colour keys on the piece shifted by the
 * same RGBA change (0..1 each, kept in range). Keys are written frames.
 */
export function adjustColorKeys(
  move: MoveFile,
  piece: string,
  at: readonly number[],
  by: readonly number[],
): MoveFile {
  const keys = move.colors?.[piece];
  if (!keys?.length || !at.length) return move;
  const next = keys.map((k): ColorKey => {
    if (!at.includes(k[0])) return k;
    const c = hexColor(k[1]).map((v, i) => Math.max(0, Math.min(1, v + (by[i] ?? 0))));
    return colorKey(k[0], colorHex(c), colorDark(k), colorHeld(k));
  });
  return tidy({ ...move, colors: { ...move.colors, [piece]: next } });
}
