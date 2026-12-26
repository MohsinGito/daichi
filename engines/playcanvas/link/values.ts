/**
 * The values of an entity, for Daichi's Inspector: its place, then each of its components, its
 * material and its scripts, with the names PlayCanvas has for them. Keys are as in `code.json`.
 */
import type { Field } from "@daichi/kit";
import type { Color, Entity, StandardMaterial, Vec3 } from "playcanvas";
import { anglesOf, placedInWorld, turnedInWorld } from "./things";

type Value = Field["value"];
type Fields = Record<string, unknown>;
type Axis = "x" | "y" | "z" | "w";
/** A point, a colour's margin, a size: whatever the engine keeps in a `Vec2` to a `Vec4`. */
type Vector = { [axis in Axis]?: number } & { clone(): Vector };

type Point = { x: number; y: number; z: number };
type Way = { at: Point; off: number };

/** One value: how it is shown, read and changed. */
export interface Handle extends Omit<Field, "value"> {
  get(): Value | undefined;
  set(value: Value): void;
}

interface Look extends Partial<Omit<Handle, "get" | "set">> {
  /** The words for a value that is a number in the engine, by that number. */
  words?: string[];
  /** What its parts are called, when it isn't X, Y and Z. */
  parts?: string[];
  /** Only then it says something. */
  when?(of: Fields): boolean;
}

const AXES: Axis[] = ["x", "y", "z", "w"];
const SHARE = { min: 0, max: 1, step: 0.05 };
const ANGLE = { unit: "°", step: 1 };
const LENGTH = { min: 0, step: 0.1 };
const SIDES = ["Left", "Bottom", "Right", "Top"];
const BLENDS = [
  "subtractive",
  "additive",
  "normal",
  "none",
  "premultiplied",
  "multiplicative",
  "additive alpha",
  "multiplicative 2x",
  "screen",
  "min",
  "max",
];

const isPicture = ({ type }: Fields) => type === "image";
const isText = ({ type }: Fields) => type === "text";
const isStretched = ({ anchor }: Fields) => {
  const { x, y, z, w } = anchor as Vector;
  return x !== z || y !== w;
};

/** Each component's title, and what one changes of it. The others show their name alone. */
const COMPONENTS: Record<string, { title: string; fields: Record<string, Look> }> = {
  camera: {
    title: "Camera",
    fields: {
      clearColor: { label: "Background" },
      projection: { words: ["perspective", "orthographic"] },
      fov: { ...ANGLE, label: "Field of view", when: ({ projection }) => projection === 0 },
      orthoHeight: { ...LENGTH, step: 0.5, when: ({ projection }) => projection === 1 },
      nearClip: { ...LENGTH, label: "Nearest drawn" },
      farClip: { ...LENGTH, label: "Farthest drawn", step: 10 },
      toneMapping: { words: ["linear", "filmic", "hejl", "aces", "aces 2", "neutral", "none"] },
      priority: { step: 1, about: "The camera with the highest one is drawn last, on top." },
      rect: { label: "Part of the picture", parts: ["X", "Y", "W", "H"], ...SHARE },
    },
  },
  light: {
    title: "Light",
    fields: {
      type: { options: ["directional", "omni", "spot"] },
      color: {},
      intensity: { min: 0, step: 0.1 },
      range: { ...LENGTH, step: 0.5, when: ({ type }) => type !== "directional" },
      innerConeAngle: { ...ANGLE, when: ({ type }) => type === "spot" },
      outerConeAngle: { ...ANGLE, when: ({ type }) => type === "spot" },
      castShadows: {},
      shadowDistance: { ...LENGTH, step: 1, when: ({ type }) => type === "directional" },
      shadowIntensity: { ...SHARE, when: ({ castShadows }) => castShadows === true },
      shadowBias: { step: 0.01, when: ({ castShadows }) => castShadows === true },
      normalOffsetBias: { step: 0.01, when: ({ castShadows }) => castShadows === true },
    },
  },
  render: {
    title: "Render",
    fields: { type: {}, castShadows: {}, receiveShadows: {} },
  },
  model: {
    title: "Model",
    fields: { type: {}, castShadows: {}, receiveShadows: {} },
  },
  sprite: {
    title: "Sprite",
    fields: {
      frame: { min: 0, step: 1 },
      color: {},
      opacity: SHARE,
      flipX: {},
      flipY: {},
      width: LENGTH,
      height: LENGTH,
      speed: { step: 0.1 },
      drawOrder: { step: 1 },
    },
  },
  screen: {
    title: "Screen",
    fields: {
      screenSpace: { about: "Flat over the picture, not a board in the world." },
      referenceResolution: {
        label: "Made for",
        parts: ["Width", "Height"],
        step: 10,
        about: "The size of picture its sizes are written for.",
      },
      scaleBlend: { ...SHARE, about: "Whether it grows with the width (0) or the height (1)." },
      priority: { step: 1, about: "The screen with the highest one is on top." },
    },
  },
  element: {
    title: "Element",
    fields: {
      // Words the player sees have this name in every engine.
      text: { key: "text", when: isText },
      fontSize: { min: 0, step: 1, when: isText },
      lineHeight: { min: 0, step: 1, when: isText },
      spacing: { min: 0, step: 0.05, when: isText },
      wrapLines: { when: isText },
      autoWidth: { when: isText },
      autoHeight: { when: isText },
      color: {},
      opacity: SHARE,
      width: { min: 0, step: 1 },
      height: { min: 0, step: 1 },
      anchor: { ...SHARE, parts: SIDES, about: "The part of what it is in that it hangs on to." },
      pivot: { ...SHARE, about: "Its own point that its place is about." },
      margin: { step: 1, parts: SIDES, when: isStretched },
      alignment: { ...SHARE, when: isText },
      outlineThickness: { ...SHARE, when: isText },
      pixelsPerUnit: { min: 0, step: 1, when: isPicture },
      useInput: { label: "Hears clicks" },
    },
  },
  button: {
    title: "Button",
    fields: {
      active: {},
      hoverTint: {},
      pressedTint: {},
      inactiveTint: {},
      fadeDuration: { min: 0, step: 10, unit: "ms" },
    },
  },
  layoutgroup: {
    title: "Layout Group",
    fields: {
      orientation: { words: ["horizontal", "vertical"] },
      spacing: { step: 1 },
      padding: { step: 1, parts: SIDES },
      alignment: SHARE,
      reverseX: {},
      reverseY: {},
      wrap: {},
    },
  },
  scrollview: {
    title: "Scroll View",
    fields: { horizontal: {}, vertical: {}, friction: SHARE, bounceAmount: SHARE },
  },
  particlesystem: {
    title: "Particle System",
    fields: {
      numParticles: { min: 0, step: 10, label: "Most at once" },
      lifetime: { min: 0, step: 0.1, unit: "s" },
      rate: { min: 0, step: 0.01, unit: "s", about: "The time between two new ones, at least." },
      rate2: { min: 0, step: 0.01, unit: "s", about: "The time between two new ones, at most." },
      loop: {},
      autoPlay: {},
      preWarm: { about: "It starts as if it had run for a while." },
      emitterShape: { words: ["box", "sphere"] },
      emitterExtents: { ...LENGTH, when: ({ emitterShape }) => emitterShape === 0 },
      emitterRadius: { ...LENGTH, when: ({ emitterShape }) => emitterShape === 1 },
      initialVelocity: { step: 0.1 },
      startAngle: ANGLE,
      startAngle2: ANGLE,
      stretch: { step: 0.1 },
      intensity: { min: 0, step: 0.1 },
      blendType: { words: BLENDS },
      lighting: {},
    },
  },
  anim: { title: "Anim", fields: { speed: { step: 0.1 }, playing: {} } },
  sound: {
    title: "Sound",
    fields: {
      volume: SHARE,
      pitch: { min: 0, step: 0.05 },
      positional: { about: "It is heard from where it is." },
      refDistance: { ...LENGTH, when: ({ positional }) => positional === true },
      maxDistance: { ...LENGTH, step: 1, when: ({ positional }) => positional === true },
      rollOffFactor: { ...LENGTH, when: ({ positional }) => positional === true },
    },
  },
  rigidbody: {
    title: "Rigid Body",
    fields: {
      type: { options: ["static", "dynamic", "kinematic"] },
      mass: { min: 0, step: 0.5, unit: "kg" },
      friction: SHARE,
      restitution: { ...SHARE, about: "How much it bounces." },
      linearDamping: SHARE,
      angularDamping: SHARE,
      linearFactor: { ...SHARE, about: "How much it moves along each way; 0 locks it." },
      angularFactor: { ...SHARE, about: "How much it turns around each way; 0 locks it." },
    },
  },
  collision: {
    title: "Collision",
    fields: {
      type: {},
      halfExtents: { ...LENGTH, when: ({ type }) => type === "box" },
      radius: { ...LENGTH, when: ({ type }) => type !== "box" && type !== "mesh" },
      height: {
        ...LENGTH,
        when: ({ type }) => type === "capsule" || type === "cylinder" || type === "cone",
      },
      axis: {
        words: ["x", "y", "z"],
        when: ({ type }) => type === "capsule" || type === "cylinder" || type === "cone",
      },
      linearOffset: { step: 0.1 },
    },
  },
};

const MATERIAL: Record<string, Look> = {
  diffuse: {},
  emissive: {},
  emissiveIntensity: { min: 0, step: 0.1 },
  specular: { when: ({ useMetalness }) => useMetalness !== true },
  metalness: { ...SHARE, when: ({ useMetalness }) => useMetalness === true },
  gloss: SHARE,
  opacity: SHARE,
  bumpiness: { min: 0, step: 0.1, when: ({ normalMap }) => Boolean(normalMap) },
};

/** `castShadows` is "Cast shadows". */
const inWords = (name: string) => {
  const words = name.replace(/([a-z])([A-Z\d])/g, "$1 $2").toLowerCase();
  return `${words[0]?.toUpperCase()}${words.slice(1)}`;
};

const isColor = (v: unknown): v is Color =>
  typeof v === "object" && v !== null && "r" in v && "fromString" in v;
const isVector = (v: unknown): v is Vector =>
  typeof v === "object" && v !== null && "x" in v && "clone" in v && !("getEulerAngles" in v);

/** One value of `of` as Daichi shows it: a point has a number for each of its axes. */
function handles(of: object, name: string, path: string, group: string, look: Look = {}): Handle[] {
  const it = of as Fields;
  const { words, parts, when, ...plain } = look;
  const now = it[name];
  if (now === undefined || now === null || when?.(it) === false) return [];
  const key = look.key ?? `${path}${name}`;
  const label = look.label ?? inWords(name);
  if (isColor(now)) {
    return [
      {
        ...plain,
        key,
        label,
        group,
        kind: "color",
        get: () => (it[name] as Color).toString(false),
        set: (value) => {
          const { a } = it[name] as Color;
          const color = (it[name] as Color).clone().fromString(String(value));
          color.a = a;
          // Given anew: an engine's setter tells what draws it.
          it[name] = color;
        },
      },
    ];
  }
  if (isVector(now)) {
    return AXES.filter((axis) => axis in now).map((axis, i) => ({
      ...plain,
      key: `${key}.${axis}`,
      label: parts?.[i] ?? axis.toUpperCase(),
      row: label,
      group,
      get: () => (it[name] as Vector)[axis],
      set: (value) => {
        const to = (it[name] as Vector).clone();
        to[axis] = value as number;
        it[name] = to;
      },
    }));
  }
  if (typeof now === "object" || typeof now === "function") return [];
  return [
    {
      ...plain,
      ...(words && { options: words }),
      key,
      label,
      group,
      get: () => (words ? words[it[name] as number] : (it[name] as Value)),
      set: (value) => {
        it[name] = words ? words.indexOf(String(value)) : value;
      },
    },
  ];
}

const ROWS = { place: ["x", "y", "z"], turn: "rotation", size: "scale" } as const;

/**
 * Its angles in the way that is nearest to what code gave: the engine keeps a quaternion, and answers
 * 180, 45, 180 for 0, 135, 0.
 */
function turnOf(entity: Entity): Point {
  const given = anglesOf.get(entity) ?? { x: 0, y: 0, z: 0 };
  const { x, y, z } = turnedInWorld.get(entity)
    ? entity.getEulerAngles()
    : entity.getLocalEulerAngles();
  const near = (v: number, to: number) => v - 360 * Math.round((v - to) / 360);
  const ways = [
    { x, y, z },
    { x: x + 180, y: 180 - y, z: z + 180 },
  ].map((way) => {
    const at = { x: near(way.x, given.x), y: near(way.y, given.y), z: near(way.z, given.z) };
    const off = Math.abs(at.x - given.x) + Math.abs(at.y - given.y) + Math.abs(at.z - given.z);
    return { at, off };
  }) as [Way, Way];
  const { at, off } = ways[0].off <= ways[1].off ? ways[0] : ways[1];
  return off < 0.01 ? given : at;
}

function ofPlace(entity: Entity): Handle[] {
  const group = "Entity";
  const world = placedInWorld.get(entity);
  const row = (
    row: string,
    keys: readonly string[],
    get: () => Point,
    set: (x: number, y: number, z: number) => void,
    look: Look,
  ): Handle[] =>
    (["x", "y", "z"] as const).map((axis, i) => ({
      ...look,
      key: keys[i] as string,
      label: axis.toUpperCase(),
      row,
      group,
      get: () => get()[axis],
      set: (value) => {
        const { x, y, z } = get();
        const to = { x, y, z };
        to[axis] = value as number;
        set(to.x, to.y, to.z);
      },
    }));
  const letters = (name: string) => ["X", "Y", "Z"].map((axis) => `${name}${axis}`);
  return [
    ...handles(entity, "enabled", "", group),
    ...row(
      "Position",
      ROWS.place,
      () => (world ? entity.getPosition() : entity.getLocalPosition()),
      (x, y, z) => (world ? entity.setPosition(x, y, z) : entity.setLocalPosition(x, y, z)),
      { step: entity.element?.screen ? 1 : 0.1 },
    ),
    ...row(
      "Rotation",
      letters(ROWS.turn),
      () => turnOf(entity),
      (x, y, z) =>
        turnedInWorld.get(entity)
          ? entity.setEulerAngles(x, y, z)
          : entity.setLocalEulerAngles(x, y, z),
      ANGLE,
    ),
    ...row(
      "Scale",
      letters(ROWS.size),
      () => entity.getLocalScale(),
      (x, y, z) => entity.setLocalScale(x, y, z),
      { step: 0.05 },
    ),
  ];
}

/** What it is painted with. Other things may have the same material: they change with it. */
function ofMaterial(entity: Entity): Handle[] {
  const painted = entity.render ?? entity.model;
  const own = painted?.type === "asset" ? undefined : painted?.material;
  const material = (own ?? painted?.meshInstances?.[0]?.material) as StandardMaterial | undefined;
  // The engine's own white one, for whatever is given none.
  if (!material || material.name === "Default Material") return [];
  const about = "Whatever else has this material changes with it.";
  return Object.entries(MATERIAL)
    .flatMap(([name, look]) => handles(material, name, "material.", "Material", { about, ...look }))
    .map((handle) => ({
      ...handle,
      set: (value) => {
        handle.set(value);
        material.update();
      },
    }));
}

/** What a script was given, and what else it keeps in the open. */
function ofScripts(entity: Entity): Handle[] {
  return (entity.script?.scripts ?? []).flatMap((script) => {
    // A script of `createScript` has a list of its attributes; a class has its fields.
    const { __attributes: listed, __scriptType: type } = script as unknown as {
      __attributes?: object;
      __scriptType: { __name: string; name: string };
    };
    const isClass = !("extend" in type);
    // `_Spin` is what a bundler may call the class `Spin`.
    const name = isClass ? type.name.replace(/^_/, "") : type.__name;
    return Object.keys(isClass ? script : (listed ?? {}))
      .filter((field) => !field.startsWith("_"))
      .flatMap((field) => handles(script, field, `script.${name}.`, name));
  });
}

function ofSounds(entity: Entity): Handle[] {
  const slots = (entity.sound?.slots ?? {}) as Record<string, object>;
  return Object.entries(slots).flatMap(([name, slot]) =>
    Object.entries({
      volume: SHARE,
      pitch: { min: 0, step: 0.05 },
      loop: {},
      autoPlay: {},
    }).flatMap(([field, look]) =>
      handles(slot, field, `sound.slots.${name}.`, `Sound: ${name}`, look),
    ),
  );
}

export function handlesOf(entity: Entity): Handle[] {
  const components = Object.entries(COMPONENTS).flatMap(([name, { title, fields }]) => {
    const component = (entity.c as Record<string, object>)[name];
    if (!component) return [];
    return ["enabled", ...Object.keys(fields)].flatMap((field) =>
      handles(component, field, `${name}.`, title, fields[field]),
    );
  });
  return [
    ...ofPlace(entity),
    ...components,
    ...ofMaterial(entity),
    ...ofSounds(entity),
    ...ofScripts(entity),
  ];
}

export const fieldsOf = (entity: Entity): Field[] =>
  handlesOf(entity).flatMap(({ get, set: _, ...field }) => {
    const value = get();
    return value === undefined || value === null ? [] : [{ ...field, value }];
  });

export function setField(entity: Entity, key: string, value: Value): void {
  handlesOf(entity)
    .find((handle) => handle.key === key)
    ?.set(value);
  // Physics keeps a place of its own.
  if (/^(?:[xyz]|rotation[XYZ])$/.test(key)) settle(entity);
}

/** Tells the physics where the entity, and what is in it, is now. */
export function settle(entity: Entity): void {
  for (const body of entity.findComponents("rigidbody"))
    (body as { teleport(to: Vec3, turn: unknown): void }).teleport(
      body.entity.getPosition(),
      body.entity.getRotation(),
    );
}
