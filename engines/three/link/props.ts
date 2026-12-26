/** The values of an object in a Three.js scene, for Daichi's Inspector. */
import type { Field } from "@daichi/kit";
import type { Json } from "@daichi/runtime/content/json";
import { Color, type Light, type Material, MathUtils, type Mesh, type Object3D } from "three";

const PLACE = { group: "Place" };
const LOOK = { group: "Look" };

type Row = Pick<Field, "about" | "step" | "unit"> & { row: string };

/** X, Y and Z side by side; `keys` as code names them. */
function row(keys: [string, string, string], v: { x: number; y: number; z: number }, as: Row) {
  return ([v.x, v.y, v.z] as const).map(
    (value, i): Field => ({
      ...PLACE,
      ...as,
      key: keys[i] as string,
      label: "XYZ"[i] ?? "",
      value,
    }),
  );
}

const degrees = ({ x, y, z }: { x: number; y: number; z: number }) => ({
  x: MathUtils.radToDeg(x),
  y: MathUtils.radToDeg(y),
  z: MathUtils.radToDeg(z),
});

export function readProps(object: Object3D): Field[] {
  const { position, rotation, scale, visible } = object;
  const { material } = object as Partial<Mesh>;
  const { color, intensity } = object as Partial<Light>;
  const [first] = Array.isArray(material) ? material : [material];
  const paint = first as (Material & { color?: Color }) | undefined;
  const more = (key: string, value: Json | undefined, as: Partial<Field> = {}): Field[] =>
    value === undefined ? [] : [{ ...LOOK, ...as, key, value }];
  const shade = color instanceof Color ? color : paint?.color;
  return [
    ...row(["x", "y", "z"], position, { row: "Position", step: 0.1 }),
    ...row(["rotationX", "rotationY", "rotationZ"], degrees(rotation), {
      row: "Rotation",
      unit: "°",
    }),
    ...row(["scaleX", "scaleY", "scaleZ"], scale, { row: "Scale", step: 0.05 }),
    ...more("visible", visible, { about: "Whether it is drawn." }),
    ...more("color", shade?.getHex(), { kind: "color" }),
    ...more("opacity", paint?.opacity, {
      about: "From see-through (0) to solid (1).",
      step: 0.05,
      min: 0,
      max: 1,
    }),
    ...more("intensity", intensity, { about: "How bright its light is.", step: 0.1, min: 0 }),
  ];
}
