/**
 * The property table (doc 25 C1): every editable property of every Phaser type Daichi supports.
 * One entry drives the inspector field, the live apply in the game and the property docs. Where the
 * game's code writes it, `../code.json` says, by the same name.
 *
 * Engine-free on purpose: `get`/`set` read and call the object's own fields and setters, so this
 * file never imports Phaser and the editor UI can load it too.
 */
import type { Json } from "@daichi/runtime/content/json";

export type PropType = "number" | "string" | "boolean" | "color" | "texture";

/**
 * How a change reaches the running game: `now` calls the setter, `rebuild` rebuilds the node
 * (keeping its root object), `restart` restarts the scene at a scenario.
 */
export type Applies = "now" | "rebuild" | "restart";

/** A game object, read structurally (no Phaser import). */
export type GameObj = Record<string, unknown>;

export interface PropDef {
  name: string;
  type: PropType;
  default: Json;
  step?: number;
  min?: number;
  max?: number;
  applies: Applies;
  /** Inspector row for compound properties: `position` shows `x` and `y` side by side. */
  pair?: string;
  get: (o: GameObj) => Json | undefined;
  set: (o: GameObj, v: Json) => void;
  doc: string;
}

export interface TypeDef {
  /** Phaser's `type` string (`Image`). */
  type: string;
  props: PropDef[];
}

// --- helpers ---------------------------------------------------------------------------------

function call(o: GameObj, method: string, ...args: unknown[]): void {
  const f = o[method];
  if (typeof f === "function") f.apply(o, args);
}

function read(o: GameObj, path: string): Json | undefined {
  let v: unknown = o;
  for (const k of path.split(".")) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return typeof v === "number" || typeof v === "string" || typeof v === "boolean" ? v : undefined;
}

const n = (v: Json): number => (typeof v === "number" ? v : Number(v) || 0);
const s = (v: Json): string => (typeof v === "string" ? v : String(v ?? ""));
const b = (v: Json): boolean => v === true;

type Extra = Partial<Omit<PropDef, "name" | "type" | "default" | "get" | "set" | "doc">>;

function prop(
  name: string,
  type: PropType,
  def: Json,
  doc: string,
  get: PropDef["get"],
  set: PropDef["set"],
  extra: Extra = {},
): PropDef {
  return { name, type, default: def, applies: "now", ...extra, get, set, doc };
}

// --- shared properties -------------------------------------------------------------------------

const position: PropDef[] = [
  prop(
    "x",
    "number",
    0,
    "Horizontal position in world pixels.",
    (o) => read(o, "x"),
    (o, v) => call(o, "setX", n(v)),
    { step: 1, pair: "position" },
  ),
  prop(
    "y",
    "number",
    0,
    "Vertical position in world pixels.",
    (o) => read(o, "y"),
    (o, v) => call(o, "setY", n(v)),
    { step: 1, pair: "position" },
  ),
];

const angle = prop(
  "angle",
  "number",
  0,
  "Rotation in degrees, clockwise.",
  (o) => read(o, "angle"),
  (o, v) => call(o, "setAngle", n(v)),
  { step: 1 },
);

const scale: PropDef[] = [
  prop(
    "scaleX",
    "number",
    1,
    "Horizontal scale; 1 is the natural size.",
    (o) => read(o, "scaleX"),
    (o, v) => {
      o.scaleX = n(v);
    },
    { step: 0.05, pair: "scale" },
  ),
  prop(
    "scaleY",
    "number",
    1,
    "Vertical scale; 1 is the natural size.",
    (o) => read(o, "scaleY"),
    (o, v) => {
      o.scaleY = n(v);
    },
    { step: 0.05, pair: "scale" },
  ),
];

const origin: PropDef[] = [
  prop(
    "originX",
    "number",
    0.5,
    "Horizontal pivot, 0 (left) to 1 (right).",
    (o) => read(o, "originX"),
    (o, v) => call(o, "setOrigin", n(v), read(o, "originY") ?? 0.5),
    { step: 0.05, min: 0, max: 1, pair: "origin" },
  ),
  prop(
    "originY",
    "number",
    0.5,
    "Vertical pivot, 0 (top) to 1 (bottom).",
    (o) => read(o, "originY"),
    (o, v) => call(o, "setOrigin", read(o, "originX") ?? 0.5, n(v)),
    { step: 0.05, min: 0, max: 1, pair: "origin" },
  ),
];

const alpha = prop(
  "alpha",
  "number",
  1,
  "Opacity, 0 (invisible) to 1 (opaque).",
  (o) => read(o, "alpha"),
  (o, v) => call(o, "setAlpha", n(v)),
  { step: 0.05, min: 0, max: 1 },
);

const depth = prop(
  "depth",
  "number",
  0,
  "Draw order in the scene; higher draws on top.",
  (o) => read(o, "depth"),
  (o, v) => call(o, "setDepth", n(v)),
  { step: 1 },
);

const visible = prop(
  "visible",
  "boolean",
  true,
  "Whether it is drawn.",
  (o) => read(o, "visible"),
  (o, v) => call(o, "setVisible", b(v)),
);

const flip: PropDef[] = [
  prop(
    "flipX",
    "boolean",
    false,
    "Mirror left to right.",
    (o) => read(o, "flipX"),
    (o, v) => call(o, "setFlipX", b(v)),
  ),
  prop(
    "flipY",
    "boolean",
    false,
    "Mirror top to bottom.",
    (o) => read(o, "flipY"),
    (o, v) => call(o, "setFlipY", b(v)),
  ),
];

const tint = prop(
  "tint",
  "color",
  0xffffff,
  "Colour multiplied into the texture (0xffffff is none).",
  (o) => read(o, "tint"),
  (o, v) => call(o, "setTint", n(v)),
);

const texture: PropDef[] = [
  prop(
    "texture",
    "texture",
    "",
    "Texture key, as loaded by the scene.",
    (o) => read(o, "texture.key"),
    (o, v) => call(o, "setTexture", s(v)),
  ),
  prop(
    "frame",
    "string",
    "",
    "Frame name inside the texture (atlases and sheets).",
    (o) => read(o, "frame.name"),
    (o, v) => call(o, "setFrame", s(v)),
  ),
];

const size: PropDef[] = [
  prop(
    "width",
    "number",
    0,
    "Width in pixels.",
    (o) => read(o, "width"),
    (o, v) => call(o, "setSize", n(v), read(o, "height") ?? 0),
    { step: 1, min: 0, pair: "size" },
  ),
  prop(
    "height",
    "number",
    0,
    "Height in pixels.",
    (o) => read(o, "height"),
    (o, v) => call(o, "setSize", read(o, "width") ?? 0, n(v)),
    { step: 1, min: 0, pair: "size" },
  ),
];

const fill: PropDef[] = [
  prop(
    "fillColor",
    "color",
    0xffffff,
    "Fill colour.",
    (o) => read(o, "fillColor"),
    (o, v) => call(o, "setFillStyle", n(v), read(o, "fillAlpha") ?? 1),
  ),
  prop(
    "fillAlpha",
    "number",
    1,
    "Fill opacity, 0 to 1.",
    (o) => read(o, "fillAlpha"),
    (o, v) => call(o, "setFillStyle", read(o, "fillColor") ?? 0xffffff, n(v)),
    { step: 0.05, min: 0, max: 1 },
  ),
];

const common: PropDef[] = [...position, angle, ...scale, alpha, depth, visible];

// --- the table -----------------------------------------------------------------------------------

const textStyle = (key: string, setter: string, doc: string, def: string): PropDef =>
  prop(
    key,
    "string",
    def,
    doc,
    (o) => read(o, `style.${key}`),
    (o, v) => call(o, setter, s(v)),
  );

/** The supported types, in inspector order. */
export const TYPES: readonly TypeDef[] = [
  {
    type: "Image",
    props: [...common, ...origin, ...flip, tint, ...texture],
  },
  {
    type: "Sprite",
    props: [...common, ...origin, ...flip, tint, ...texture],
  },
  {
    type: "Text",
    props: [
      ...common,
      ...origin,
      ...flip,
      prop(
        "text",
        "string",
        "",
        "The text shown.",
        (o) => read(o, "text"),
        (o, v) => call(o, "setText", s(v)),
      ),
      textStyle("fontSize", "setFontSize", "Font size, e.g. 32px.", "16px"),
      textStyle("fontFamily", "setFontFamily", "Font family.", "Courier"),
      textStyle("color", "setColor", "Text colour as CSS, e.g. #ffffff.", "#fff"),
    ],
  },
  {
    type: "BitmapText",
    props: [
      ...common,
      ...origin,
      ...flip,
      tint,
      prop(
        "font",
        "string",
        "",
        "Bitmap font key.",
        (o) => read(o, "font"),
        (o, v) => call(o, "setFont", s(v)),
      ),
      prop(
        "text",
        "string",
        "",
        "The text shown.",
        (o) => read(o, "text"),
        (o, v) => call(o, "setText", s(v)),
      ),
      prop(
        "fontSize",
        "number",
        0,
        "Font size in pixels.",
        (o) => read(o, "fontSize"),
        (o, v) => call(o, "setFontSize", n(v)),
        { step: 1, min: 0 },
      ),
    ],
  },
  { type: "Container", props: common },
  {
    type: "NineSlice",
    props: [...common, ...origin, ...texture, ...size],
  },
  {
    type: "TileSprite",
    props: [
      ...common,
      ...origin,
      ...flip,
      tint,
      ...size,
      ...texture,
      prop(
        "tilePositionX",
        "number",
        0,
        "Horizontal scroll of the tiled texture.",
        (o) => read(o, "tilePositionX"),
        (o, v) => {
          o.tilePositionX = n(v);
        },
        { step: 1, pair: "tilePosition" },
      ),
      prop(
        "tilePositionY",
        "number",
        0,
        "Vertical scroll of the tiled texture.",
        (o) => read(o, "tilePositionY"),
        (o, v) => {
          o.tilePositionY = n(v);
        },
        { step: 1, pair: "tilePosition" },
      ),
    ],
  },
  {
    type: "Rectangle",
    props: [...common, ...origin, ...size, ...fill],
  },
  {
    type: "Ellipse",
    props: [...common, ...origin, ...size, ...fill],
  },
  {
    // A circle too.
    type: "Arc",
    props: [
      ...common,
      ...origin,
      prop(
        "radius",
        "number",
        128,
        "Radius in pixels.",
        (o) => read(o, "radius"),
        (o, v) => call(o, "setRadius", n(v)),
        { step: 1, min: 0 },
      ),
      ...fill,
    ],
  },
  // Drawn with calls (`fillRect`, `lineTo`…); only where it sits and how it shows are props.
  { type: "Graphics", props: common },
];

const byType = new Map(TYPES.map((t) => [t.type, t]));

/** The table entry for a Phaser `type` string (`Image`), if Daichi supports it. */
export function typeDef(type: string): TypeDef | undefined {
  return byType.get(type);
}

/** One property of a type. */
export function propDef(type: string, name: string): PropDef | undefined {
  return byType.get(type)?.props.find((p) => p.name === name);
}

/** Every table property's current value on a live object. */
export function readProps(type: string, o: GameObj): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const p of byType.get(type)?.props ?? []) {
    const v = p.get(o);
    if (v !== undefined) out[p.name] = v;
  }
  return out;
}

/**
 * Sets properties on a live object through the table (`applies: now`). Returns the names that
 * the table doesn't know or that need more than a setter.
 */
export function applyProps(type: string, o: GameObj, values: Record<string, Json>): string[] {
  const skipped: string[] = [];
  for (const [name, v] of Object.entries(values)) {
    const p = propDef(type, name);
    if (p && p.applies === "now") p.set(o, v);
    else skipped.push(name);
  }
  return skipped;
}
