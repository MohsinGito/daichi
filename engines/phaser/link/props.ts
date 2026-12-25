/**
 * The values of what Phaser makes: how each is shown, read from the running game and set in it.
 * Where the game's code writes one, `../code.json` says, by the same name.
 */
import type { Field } from "@daichi/kit";
import type { Json } from "@daichi/runtime/content/json";

/** A game object, by its own fields and setters. */
type GameObj = Record<string, unknown>;

interface Prop extends Omit<Field, "value"> {
  get: (o: GameObj) => Json | undefined;
  set: (o: GameObj, v: Json) => void;
}

function read(o: GameObj, path: string): Json | undefined {
  let v: unknown = o;
  for (const k of path.split(".")) v = (v as GameObj | null | undefined)?.[k];
  return typeof v === "number" || typeof v === "string" || typeof v === "boolean" ? v : undefined;
}

/** Calls a setter of the object with the new value, and what it needs beside it. */
const by =
  (method: string, args: (o: GameObj, v: Json) => unknown[] = (_, v) => [v]) =>
  (o: GameObj, v: Json) => {
    const setter = o[method];
    if (typeof setter === "function") setter.apply(o, args(o, v));
  };

/** Sets the object's field of this name. */
const field = (key: string) => (o: GameObj, v: Json) => {
  o[key] = v;
};

/** One value; read from the field of the same name unless `get` says otherwise. */
function prop(key: string, about: string, set: Prop["set"], more: Partial<Prop> = {}): Prop {
  return { key, about, get: (o) => read(o, key), set, ...more };
}

const PLACE = { group: "Place" };
const LOOK = { group: "Look" };
const SHARE = { step: 0.05, min: 0, max: 1 };

const place: Prop[] = [
  prop("x", "Where it is from left to right.", by("setX"), {
    ...PLACE,
    row: "Position",
    label: "X",
  }),
  prop("y", "Where it is from top to bottom.", by("setY"), {
    ...PLACE,
    row: "Position",
    label: "Y",
  }),
  prop("angle", "How far it is turned, clockwise.", by("setAngle"), {
    ...PLACE,
    label: "Rotation",
    unit: "°",
  }),
  prop("scaleX", "How wide it is drawn: 1 is its own size.", field("scaleX"), {
    ...PLACE,
    row: "Scale",
    label: "X",
    step: 0.05,
  }),
  prop("scaleY", "How high it is drawn: 1 is its own size.", field("scaleY"), {
    ...PLACE,
    row: "Scale",
    label: "Y",
    step: 0.05,
  }),
];

const origin: Prop[] = [
  prop(
    "originX",
    "The point it is placed and turned by, from left (0) to right (1).",
    by("setOrigin", (o, v) => [v, o.originY]),
    { ...PLACE, ...SHARE, row: "Origin", label: "X" },
  ),
  prop(
    "originY",
    "The point it is placed and turned by, from top (0) to bottom (1).",
    by("setOrigin", (o, v) => [o.originX, v]),
    { ...PLACE, ...SHARE, row: "Origin", label: "Y" },
  ),
];

const look: Prop[] = [
  prop("visible", "Whether it is drawn.", by("setVisible"), LOOK),
  prop("alpha", "From see-through (0) to solid (1).", by("setAlpha"), { ...LOOK, ...SHARE }),
  prop("depth", "Higher is drawn over lower.", by("setDepth"), LOOK),
];

const flip: Prop[] = [
  prop("flipX", "Mirrored from left to right.", by("setFlipX"), {
    ...LOOK,
    row: "Flip",
    label: "X",
  }),
  prop("flipY", "Mirrored from top to bottom.", by("setFlipY"), {
    ...LOOK,
    row: "Flip",
    label: "Y",
  }),
];

const tint = prop("tint", "A colour laid over the picture; white is none.", by("setTint"), {
  ...LOOK,
  kind: "color",
});

const texture: Prop[] = [
  prop("texture", "Its picture, by the name the game loads it as.", by("setTexture"), {
    get: (o) => read(o, "texture.key"),
  }),
  prop("frame", "Which part of the picture, when it holds several.", by("setFrame"), {
    get: (o) => read(o, "frame.name"),
  }),
];

const size: Prop[] = [
  prop(
    "width",
    "How wide it is.",
    by("setSize", (o, v) => [v, o.height]),
    {
      row: "Size",
      label: "W",
      min: 0,
    },
  ),
  prop(
    "height",
    "How high it is.",
    by("setSize", (o, v) => [o.width, v]),
    {
      row: "Size",
      label: "H",
      min: 0,
    },
  ),
];

const fill: Prop[] = [
  prop(
    "fillColor",
    "The colour inside.",
    by("setFillStyle", (o, v) => [v, o.fillAlpha]),
    { kind: "color" },
  ),
  prop(
    "fillAlpha",
    "The colour inside, from see-through (0) to solid (1).",
    by("setFillStyle", (o, v) => [o.fillColor, v]),
    SHARE,
  ),
];

const text = prop("text", "The words shown.", by("setText"));

const style = (key: string, about: string, setter: string, more: Partial<Prop> = {}) =>
  prop(key, about, by(setter), { get: (o) => read(o, `style.${key}`), ...more });

/** The values of each type, in the order they are shown. */
const TYPES: Record<string, Prop[]> = {
  Image: [...place, ...origin, ...texture, ...look, ...flip, tint],
  Sprite: [...place, ...origin, ...texture, ...look, ...flip, tint],
  Text: [
    ...place,
    ...origin,
    text,
    style("fontSize", "How big the words are: 32px.", "setFontSize"),
    style("fontFamily", "The font.", "setFontFamily", { label: "Font" }),
    style("color", "The colour of the words.", "setColor", { kind: "color" }),
    ...look,
    ...flip,
  ],
  BitmapText: [
    ...place,
    ...origin,
    text,
    prop("font", "The font, by the name the game loads it as.", by("setFont")),
    prop("fontSize", "How big the words are.", by("setFontSize"), { min: 0 }),
    ...look,
    ...flip,
    tint,
  ],
  Container: [...place, ...look],
  NineSlice: [...place, ...origin, ...texture, ...size, ...look],
  TileSprite: [
    ...place,
    ...origin,
    ...texture,
    ...size,
    prop("tilePositionX", "How far the tiles are moved sideways.", field("tilePositionX"), {
      row: "Tiles",
      label: "X",
    }),
    prop("tilePositionY", "How far the tiles are moved down.", field("tilePositionY"), {
      row: "Tiles",
      label: "Y",
    }),
    ...look,
    ...flip,
    tint,
  ],
  Rectangle: [...place, ...origin, ...size, ...fill, ...look],
  Ellipse: [...place, ...origin, ...size, ...fill, ...look],
  // A circle too.
  Arc: [
    ...place,
    ...origin,
    prop("radius", "From its middle to its edge.", by("setRadius"), { min: 0 }),
    ...fill,
    ...look,
  ],
};
/** What any other type may have: the other shapes, a drawing, a video. */
const OTHER = [...place, ...origin, ...fill, ...look];

const propsOf = (type: string) => TYPES[type] ?? OTHER;

/** The object's values as they are now; one it doesn't have isn't among them. */
export function readProps(type: string, object: object): Field[] {
  return propsOf(type).flatMap(({ get, set: _, ...shown }) => {
    const value = get(object as GameObj);
    return value === undefined ? [] : [{ ...shown, value }];
  });
}

export function setProp(type: string, object: object, key: string, value: Json): void {
  propsOf(type)
    .find((p) => p.key === key)
    ?.set(object as GameObj, value);
}
