import {
  type Asset,
  Color,
  calculateNormals,
  type GraphicsDevice,
  Mesh,
  PRIMITIVE_TRIANGLES,
  StandardMaterial,
  type Texture,
} from "playcanvas";

const painted = new Map<string, StandardMaterial>();

/** A material belongs to one graphics device: a game that is made anew paints anew. */
export const newPaint = () => painted.clear();

/** One plain colour, the same material for everything painted with it. */
export function paint(colour: string, gloss = 0.35): StandardMaterial {
  const key = `${colour} ${gloss}`;
  const known = painted.get(key);
  if (known) return known;
  const material = new StandardMaterial();
  material.name = key;
  material.diffuse = new Color().fromString(colour);
  material.gloss = gloss;
  material.update();
  painted.set(key, material);
  return material;
}

/** A colour that shines by itself, near and far alike. */
export function glow(colour: string): StandardMaterial {
  const known = painted.get(`glow ${colour}`);
  if (known) return known;
  const material = new StandardMaterial();
  material.name = `glow ${colour}`;
  material.diffuse = new Color(0, 0, 0);
  material.emissive = new Color().fromString(colour);
  // Brighter than white: the camera's tone mapping takes some of it away.
  material.emissiveIntensity = 2.4;
  material.useFog = false;
  material.update();
  painted.set(material.name, material);
  return material;
}

/** A picture on every side. */
export function pictured({ name, resource }: Asset): StandardMaterial {
  const known = painted.get(name);
  if (known) return known;
  const material = new StandardMaterial();
  material.name = name;
  material.diffuseMap = resource as Texture;
  material.gloss = 0.3;
  material.update();
  painted.set(name, material);
  return material;
}

/** A mesh with hard edges, from its triangles' corners. */
export function faceted(device: GraphicsDevice, corners: number[]): Mesh {
  const mesh = new Mesh(device);
  mesh.setPositions(corners);
  mesh.setNormals(calculateNormals(corners, [...Array(corners.length / 3).keys()]));
  mesh.update(PRIMITIVE_TRIANGLES);
  return mesh;
}

/** A roof with its ridge towards the camera, on walls that are `wide` and `deep`. */
export function gable(device: GraphicsDevice, wide: number, high: number, deep: number): Mesh {
  const at = (x: number, y: number, z: number): Corner => [
    (x * wide) / 2,
    y * high,
    (z * deep) / 2,
  ];
  const front = [at(-1, 0, 1), at(1, 0, 1), at(0, 1, 1)];
  const back = [at(1, 0, -1), at(-1, 0, -1), at(0, 1, -1)];
  const right = [at(1, 0, 1), at(1, 0, -1), at(0, 1, -1), at(1, 0, 1), at(0, 1, -1), at(0, 1, 1)];
  const left = [at(-1, 0, -1), at(-1, 0, 1), at(0, 1, 1), at(-1, 0, -1), at(0, 1, 1), at(0, 1, -1)];
  return faceted(device, [...front, ...back, ...right, ...left].flat());
}

type Corner = [number, number, number];

/**
 * A ship's hull, narrow at the water and at the bow, which points away from the camera. The cargo
 * stands at `z` 0.
 */
export function hull(device: GraphicsDevice, width: number, height: number): Mesh {
  // From stern to bow: half its width at the top and at the water, and how high it is.
  const ribs = [
    { z: 1.3, top: 0.46, low: 0.3, high: 1 },
    { z: 0.6, top: 0.5, low: 0.36, high: 1 },
    { z: -3.4, top: 0.5, low: 0.36, high: 1.05 },
    { z: -5, top: 0.32, low: 0.16, high: 1.25 },
    { z: -6, top: 0.02, low: 0.01, high: 1.45 },
  ].map(({ z, top, low, high }) => ({
    low: (side: number): Corner => [side * low * width, -0.4, z],
    top: (side: number): Corner => [side * top * width, high * height, z],
  }));
  const corners: number[] = [];
  const face = (a: Corner, b: Corner, c: Corner, d: Corner) =>
    corners.push(...a, ...b, ...c, ...a, ...c, ...d);
  ribs.slice(1).forEach((far, i) => {
    const near = ribs[i] ?? far;
    face(near.low(1), far.low(1), far.top(1), near.top(1));
    face(far.low(-1), near.low(-1), near.top(-1), far.top(-1));
    face(near.top(-1), near.top(1), far.top(1), far.top(-1));
  });
  const [stern] = ribs;
  if (stern) face(stern.low(-1), stern.low(1), stern.top(1), stern.top(-1));
  return faceted(device, corners);
}
