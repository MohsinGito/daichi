/** The values of the things in a Babylon.js game, for Daichi's Inspector. Keys are as in `code.json`. */
import type { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Node } from "@babylonjs/core/node";
import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import type { Control } from "@babylonjs/gui/2D/controls/control";
import type { ValueAndUnit } from "@babylonjs/gui/2D/valueAndUnit";
import type { Field } from "@daichi/kit";
import { type Item, isMesh } from "./things";

type Value = Field["value"];

/** One value: how it is shown, read and changed. */
export interface Handle extends Omit<Field, "value"> {
  get(): Value | undefined;
  set(value: Value): void;
}

type Look = Partial<Omit<Handle, "get" | "set">>;
type Fields = Record<string, unknown>;

const PLACE = { group: "Place" };
const LOOK = { group: "Look" };
const MATERIAL = { group: "Material" };
const SHARE = { min: 0, max: 1, step: 0.05 };

/** The fields of `from` that it has, each under its own name after `path`. */
function plain(from: object, names: Record<string, Look>, path = ""): Handle[] {
  const it = from as Fields;
  return Object.entries(names)
    .filter(([name]) => name in it)
    .map(([name, look]) => ({
      ...look,
      key: `${path}${name}`,
      // Babylon writes "without an end" as the largest number there is.
      get: () => (it[name] === Number.MAX_VALUE ? undefined : (it[name] as Value | undefined)),
      set: (value) => {
        it[name] = value;
      },
    }));
}

/** X, Y and Z of a point side by side. */
function xyz(
  row: string,
  keys: [string, string, string],
  at: { x: number; y: number; z: number } | null | undefined,
  look: Look = {},
): Handle[] {
  if (!at) return [];
  return (["x", "y", "z"] as const).map((axis, i) => ({
    ...look,
    key: keys[i] as string,
    label: axis.toUpperCase(),
    row,
    get: () => at[axis],
    set: (value) => {
      at[axis] = value as number;
    },
  }));
}

const isColor = (v: unknown): v is Color3 | Color4 =>
  typeof v === "object" && v !== null && "toHexString" in v;

/** The colours of `from` that it has: Babylon counts each part of one from 0 to 1. */
function colors(from: object, names: Record<string, Look>, path = ""): Handle[] {
  const it = from as Fields;
  return Object.entries(names)
    .filter(([name]) => isColor(it[name]))
    .map(([name, look]) => ({
      ...look,
      key: `${path}${name}`,
      kind: "color" as const,
      // A `Color4` says how see-through it is at the end.
      get: () => (it[name] as Color3).toHexString().slice(0, 7),
      set: (value) => {
        const to = Number.parseInt(String(value).slice(1), 16);
        const color = it[name] as Color3;
        [color.r, color.g, color.b] = [16, 8, 0].map((by) => ((to >> by) & 255) / 255) as [
          number,
          number,
          number,
        ];
        // Told that it is another one, in case it draws only what changed.
        it[name] = color;
      },
    }));
}

/** Babylon turns a thing by angles, or by a quaternion once something rolled it. */
function rotation(it: TransformNode): Handle[] {
  const turn = () => it.rotationQuaternion?.toEulerAngles() ?? it.rotation;
  return (["x", "y", "z"] as const).map((axis) => ({
    ...PLACE,
    key: `rotation${axis.toUpperCase()}`,
    label: axis.toUpperCase(),
    row: "Rotation",
    unit: "rad",
    step: 0.05,
    get: () => turn()[axis],
    set: (value) => {
      const to = turn();
      to[axis] = value as number;
      const now = it.rotationQuaternion;
      if (now) (now.constructor as typeof Quaternion).FromEulerVectorToRef(to, now);
    },
  }));
}

function ofNode(it: Node): Handle[] {
  const { position, rotation: angles, scaling } = it as Partial<TransformNode>;
  const { direction, target } = it as { direction?: Vector3; target?: Vector3 };
  const { material = null } = it as { material?: object | null };
  const orbits = "alpha" in it && "beta" in it;
  return [
    // A camera that goes round something is placed by its orbit.
    ...(orbits ? [] : xyz("Position", ["x", "y", "z"], position, { ...PLACE, step: 0.1 })),
    ...(angles && !orbits ? rotation(it as TransformNode) : []),
    ...xyz("Scale", ["scaleX", "scaleY", "scaleZ"], scaling, { ...PLACE, step: 0.05 }),
    ...(orbits
      ? [
          ...plain(it, {
            alpha: { ...PLACE, unit: "rad", step: 0.05, about: "Its angle around the target." },
            beta: { ...PLACE, unit: "rad", step: 0.05, about: "Its angle from straight above." },
            radius: { ...PLACE, step: 0.5, min: 0, about: "How far it is from the target." },
          }),
          ...xyz("Target", ["targetX", "targetY", "targetZ"], target, { ...PLACE, step: 0.1 }),
        ]
      : []),
    ...xyz("Direction", ["directionX", "directionY", "directionZ"], direction, {
      ...PLACE,
      step: 0.05,
    }),
    ...("fov" in it
      ? plain(it, {
          fov: { ...LOOK, label: "Field of view", unit: "rad", step: 0.05 },
          minZ: { ...LOOK, label: "Nearest drawn", step: 0.1 },
          maxZ: { ...LOOK, label: "Farthest drawn", step: 10 },
        })
      : []),
    ...("intensity" in it
      ? [
          ...plain(it, {
            intensity: { ...LOOK, step: 0.05, min: 0, about: "How bright its light is." },
          }),
          ...colors(it, {
            diffuse: { ...LOOK, label: "Light color" },
            specular: { ...LOOK, label: "Shine color" },
            groundColor: { ...LOOK, label: "Light from below" },
          }),
          ...plain(it, { range: { ...LOOK, step: 1, min: 0 } }),
        ]
      : []),
    ...(isMesh(it)
      ? plain(it, {
          visibility: { ...LOOK, ...SHARE, about: "From see-through (0) to solid (1)." },
          isVisible: { ...LOOK, label: "Visible" },
        })
      : []),
    ...(material ? ofMaterial(material) : []),
  ];
}

/** What a mesh is painted with. Other meshes may have the same material: they change with it. */
function ofMaterial(it: object): Handle[] {
  return [
    ...colors(
      it,
      {
        diffuseColor: { ...MATERIAL, label: "Color" },
        albedoColor: { ...MATERIAL, label: "Color" },
        baseColor: { ...MATERIAL, label: "Color" },
        emissiveColor: { ...MATERIAL, label: "Glow" },
        specularColor: { ...MATERIAL, label: "Shine" },
      },
      "material.",
    ),
    ...plain(
      it,
      {
        alpha: { ...MATERIAL, ...SHARE, label: "Solid" },
        metallic: { ...MATERIAL, ...SHARE, label: "Metal" },
        roughness: { ...MATERIAL, ...SHARE, label: "Rough" },
        specularPower: { ...MATERIAL, label: "Shine sharpness", min: 0, step: 1 },
        wireframe: { ...MATERIAL, label: "Only its lines" },
      },
      "material.",
    ),
  ];
}

/** No UI at all: a size is then said as it is. */
const UNSCALED = undefined as unknown as AdvancedDynamicTexture;

/** Sizes in a UI as the code says them, `"26px"`. Read as `it.left`, they are as large as drawn now. */
function sizes(it: Control, names: Record<string, Look>): Handle[] {
  const parts = it as unknown as Record<string, ValueAndUnit>;
  return Object.entries(names).flatMap(([name, look]): Handle[] => {
    const size = parts[`_${name}`];
    if (!size) return [];
    return [
      {
        ...look,
        key: name,
        // As a number where a game says it as one.
        get: () => (name === "fontSize" && size.isPixel ? size.value : size.toString(UNSCALED)),
        set(value) {
          size.fromString(String(value));
          it.markAsDirty();
        },
      },
    ];
  });
}

function ofControl(it: Control): Handle[] {
  // A button's words are a part of their own in it.
  const words = (it as { textBlock?: object | null }).textBlock ?? it;
  return [
    ...plain(words, { text: LOOK }),
    ...plain(it, { color: { ...LOOK, kind: "color" }, background: { ...LOOK, kind: "color" } }),
    ...sizes(it, { fontSize: LOOK }),
    ...plain(it, { alpha: { ...LOOK, ...SHARE } }),
    ...sizes(it, { left: PLACE, top: PLACE, width: PLACE, height: PLACE }),
    ...plain(it, {
      rotation: { ...PLACE, unit: "rad", step: 0.05 },
      zIndex: { ...PLACE, label: "Order", step: 1 },
      cornerRadius: { ...LOOK, min: 0, step: 1 },
      thickness: { ...LOOK, min: 0, step: 1 },
      outlineWidth: { ...LOOK, min: 0, step: 1 },
    }),
  ];
}

function ofParticles(it: object): Handle[] {
  const { gravity } = it as { gravity?: Vector3 };
  const { emitter } = it as { emitter?: Vector3 | Node | null };
  const group = { group: "Particles" };
  return [
    ...(emitter && "x" in emitter
      ? xyz("Position", ["x", "y", "z"], emitter, { ...PLACE, step: 0.1 })
      : []),
    ...plain(it, {
      emitRate: { ...group, label: "New ones a second", min: 0, step: 5 },
      updateSpeed: { ...group, label: "Speed", min: 0, step: 0.001 },
      minSize: { ...group, label: "Smallest", min: 0, step: 0.05 },
      maxSize: { ...group, label: "Largest", min: 0, step: 0.05 },
      minLifeTime: { ...group, label: "Shortest life", unit: "s", min: 0, step: 0.05 },
      maxLifeTime: { ...group, label: "Longest life", unit: "s", min: 0, step: 0.05 },
      minEmitPower: { ...group, label: "Weakest push", step: 0.1 },
      maxEmitPower: { ...group, label: "Strongest push", step: 0.1 },
    }),
    ...colors(it, {
      color1: { ...group, label: "Color 1" },
      color2: { ...group, label: "Color 2" },
      colorDead: { ...group, label: "Color at the end" },
    }),
    ...xyz("Gravity", ["gravityX", "gravityY", "gravityZ"], gravity, { ...group, step: 0.1 }),
  ];
}

export function handlesOf({ kind, it }: Item): Handle[] {
  switch (kind) {
    case "node":
      return ofNode(it);
    case "sprite":
      return [
        ...xyz("Position", ["x", "y", "z"], it.position, { ...PLACE, step: 0.1 }),
        ...plain(it, {
          width: { ...PLACE, min: 0, step: 0.1 },
          height: { ...PLACE, min: 0, step: 0.1 },
          angle: { ...PLACE, unit: "rad", step: 0.05 },
          cellIndex: { ...LOOK, label: "Picture", min: 0, step: 1 },
          isVisible: { ...LOOK, label: "Visible" },
        }),
        ...colors(it, { color: LOOK }),
      ];
    case "sprites":
      return [];
    case "particles":
      return ofParticles(it);
    case "ui":
      return plain(it, {
        idealWidth: { min: 0, step: 10, about: "The width its sizes are written for; 0: none." },
        idealHeight: { min: 0, step: 10, about: "The height its sizes are written for; 0: none." },
        renderScale: { min: 0.1, step: 0.1 },
      });
    case "control":
      return ofControl(it);
  }
}

export const fieldsOf = (item: Item): Field[] =>
  handlesOf(item).flatMap(({ get, set: _, ...field }) => {
    const value = get();
    return value === undefined || value === null ? [] : [{ ...field, value }];
  });

export function setField(item: Item, key: string, value: Value): void {
  handlesOf(item)
    .find((handle) => handle.key === key)
    ?.set(value);
  // One that stands still for good keeps its place until it is told.
  if (item.kind === "node" && isMesh(item.it) && item.it.isWorldMatrixFrozen)
    item.it.freezeWorldMatrix();
}
