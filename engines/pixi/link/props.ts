/**
 * The values of what is on the stage: how each is shown, read from the running game and set in it.
 * Where the game's code writes one, `../code.json` says, by the same name.
 */
import type { Field } from "@daichi/kit";
import type { Json } from "@daichi/runtime/content/json";
import { pictureOf, type Shown, typeOf } from "./pixi";

type Fields = Record<string, unknown>;

interface Prop extends Omit<Field, "value"> {
  get(thing: Shown): Json | undefined;
  set(thing: Shown, value: Json): void;
}

/** The object a path ends in, and its last name: `style.fontSize`. */
function end(thing: object, path: string): [Fields | undefined, string] {
  const names = path.split(".");
  const last = names.pop() ?? "";
  let at: unknown = thing;
  for (const name of names) at = (at as Fields | undefined)?.[name];
  return [at as Fields | undefined, last];
}

/** One value: PixiJS's own field at `path`, or of the same name. */
function prop(
  key: string,
  about: string,
  { path = key, ...more }: Partial<Field & { path: string }> = {},
): Prop {
  return {
    key,
    about,
    ...more,
    get(thing) {
      const [at, name] = end(thing, path);
      const value = at?.[name];
      return typeof value === "number" || typeof value === "string" || typeof value === "boolean"
        ? value
        : undefined;
    },
    set(thing, value) {
      const [at, name] = end(thing, path);
      if (at) at[name] = value;
    },
  };
}

const PLACE = { group: "Place" };
const LOOK = { group: "Look" };
const SHARE = { step: 0.05, min: 0, max: 1 };

const place: Prop[] = [
  prop("x", "Where it is from left to right, in what it is in.", {
    ...PLACE,
    row: "Position",
    label: "X",
  }),
  prop("y", "Where it is from top to bottom, in what it is in.", {
    ...PLACE,
    row: "Position",
    label: "Y",
  }),
  prop("angle", "How far it is turned, clockwise.", {
    ...PLACE,
    row: "Rotation",
    unit: "°",
  }),
  prop("scaleX", "How wide it is drawn: 1 is its own size.", {
    ...PLACE,
    path: "scale.x",
    row: "Scale",
    label: "X",
    step: 0.05,
  }),
  prop("scaleY", "How high it is drawn: 1 is its own size.", {
    ...PLACE,
    path: "scale.y",
    row: "Scale",
    label: "Y",
    step: 0.05,
  }),
  prop("anchorX", "The point it is placed and turned by, from left (0) to right (1).", {
    ...PLACE,
    ...SHARE,
    path: "anchor.x",
    row: "Anchor",
    label: "X",
  }),
  prop("anchorY", "The point it is placed and turned by, from top (0) to bottom (1).", {
    ...PLACE,
    ...SHARE,
    path: "anchor.y",
    row: "Anchor",
    label: "Y",
  }),
];

const size: Prop[] = [
  prop("width", "How wide it is.", { row: "Size", label: "W", min: 0 }),
  prop("height", "How high it is.", { row: "Size", label: "H", min: 0 }),
];

const look: Prop[] = [
  prop("visible", "Whether it is drawn.", LOOK),
  prop("alpha", "From see-through (0) to solid (1).", { ...LOOK, ...SHARE }),
  prop("tint", "A colour laid over it; white is none.", { ...LOOK, kind: "color" }),
  prop("zIndex", "Higher is drawn over lower, where the container around it sorts its children.", {
    ...LOOK,
    label: "Order",
  }),
];

const words: Prop[] = [
  prop("text", "The words shown."),
  prop("fontSize", "How big the words are.", { path: "style.fontSize", min: 0 }),
  prop("fontFamily", "The font.", { path: "style.fontFamily", label: "Font" }),
  prop("fill", "The colour of the words.", {
    path: "style.fill",
    label: "Color",
    kind: "color",
  }),
];

const tiles: Prop[] = [
  prop("tilePositionX", "How far the tiles are moved sideways.", {
    path: "tilePosition.x",
    row: "Tiles",
    label: "X",
  }),
  prop("tilePositionY", "How far the tiles are moved down.", {
    path: "tilePosition.y",
    row: "Tiles",
    label: "Y",
  }),
];

const animation = prop("animationSpeed", "Pictures a frame: 1 is a new one each frame.", {
  label: "Speed",
  step: 0.05,
});

/** The picture, by the name the game loads it as. Nothing to type: code says it as a texture. */
const picture: Prop = {
  key: "picture",
  about: "The picture it shows.",
  get: pictureOf,
  set() {},
};

function propsOf(thing: Shown): Prop[] {
  switch (typeOf(thing)) {
    case "Text":
    case "HTMLText":
    case "BitmapText":
      return [...place, ...words, ...look];
    case "TilingSprite":
      return [...place, picture, ...size, ...tiles, ...look];
    case "NineSliceSprite":
      return [...place, picture, ...size, ...look];
    case "AnimatedSprite":
      return [...place, picture, animation, ...look];
    case "Sprite":
      return [...place, picture, ...look];
    default:
      return [...place, ...look];
  }
}

/** Its values as they are now; one it doesn't have isn't among them. */
export function readProps(thing: Shown): Field[] {
  return propsOf(thing).flatMap(({ get, set: _, ...shown }) => {
    const value = get(thing);
    return value === undefined ? [] : [{ ...shown, value }];
  });
}

export function readProp(thing: Shown, key: string): Json | undefined {
  return propsOf(thing)
    .find((one) => one.key === key)
    ?.get(thing);
}

export function setProp(thing: Shown, key: string, value: Json): void {
  propsOf(thing)
    .find((one) => one.key === key)
    ?.set(thing, value);
}
