/**
 * Rigged 2D characters in Three.js: flat meshes on the XY plane, facing +z, drawn again at every
 * update. A content file places one with a `mesh` node:
 * `{ "type": "mesh", "character": "wren", "clip": "idle" }`. What a character does is the same in
 * every engine (`runtime/src/rig/character.ts`).
 */

import type { JsonObject } from "@daichi/runtime/content/json";
import { num, str } from "@daichi/runtime/content/json";
import { character } from "@daichi/runtime/rig/character";
import { pictureOf } from "@daichi/runtime/rig/files";
import type { Blend } from "@daichi/runtime/rig/model";
import type { Run } from "@daichi/runtime/rig/runs";
import type { ShippedRig } from "@daichi/runtime/rig/shipped";
import {
  AdditiveBlending,
  type Blending,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MultiplyBlending,
  NormalBlending,
  type Object3D,
  OneFactor,
  OneMinusSrcColorFactor,
  type Scene,
  SRGBColorSpace,
  Texture,
} from "three";
import type { WorldCtx } from "./world";

const textures = new WeakMap<ShippedRig, Texture>();

function textureOf(file: ShippedRig): Texture {
  const made = textures.get(file);
  if (made) return made;
  const texture = new Texture(pictureOf(file));
  texture.colorSpace = SRGBColorSpace;
  // Our UVs run top-down, as the picture does.
  texture.flipY = false;
  texture.needsUpdate = true;
  textures.set(file, texture);
  return texture;
}

const BLENDS: Record<Blend, Blending> = {
  normal: NormalBlending,
  additive: AdditiveBlending,
  multiply: MultiplyBlending,
  // Three.js has none: the material's two factors below are it.
  screen: CustomBlending,
};

type Flat = Mesh<BufferGeometry, MeshBasicMaterial>;

/**
 * A playing character. `play`, `queue` and `wear` drive it; `update(dt)` moves it on, like an
 * animation mixer (one a content file placed is moved on by the content loader's clock).
 */
export class RigObject extends character(Group) {
  /** On their own, not as `geometry` here: Three.js would measure and pick this group by that. */
  private readonly meshes: Flat[] = [];
  private readonly size: number;

  /** `size`: world units per pixel of the character's art. */
  constructor(id: string, file: ShippedRig, size: number) {
    super();
    this.name = id;
    this.size = size;
    this.become(id, file);
    this.update(0);
  }

  /** Moves on by `dt` seconds and draws what it looks like then. */
  update(dt: number): void {
    this.advance(dt);
  }

  /** Lets go of what it holds on the graphics card, once the game is done with it. */
  override dispose(): void {
    for (const { geometry, material } of this.meshes) {
      geometry.dispose();
      material.dispose();
    }
  }

  protected override tell(event: string, what: object): void {
    this.dispatchEvent({ ...what, type: event } as never);
  }

  protected override show(runs: readonly Run[]): void {
    runs.forEach((run, i) => {
      const { geometry, material } = this.mesh(i);
      const [r, g, b, a] = run.color;
      material.blending = BLENDS[run.blend];
      material.color.setRGB(r, g, b, SRGBColorSpace);
      material.opacity = a;
      const place = put(geometry, "position", run.positions.length / 2, 3);
      for (let v = 0; v < place.count; v++)
        place.setXY(v, run.positions[v * 2] ?? 0, run.positions[v * 2 + 1] ?? 0);
      put(geometry, "uv", run.uvs.length / 2, 2).set(run.uvs);
      let index = geometry.index;
      if (index?.count !== run.triangles.length) {
        index = new BufferAttribute(new Uint32Array(run.triangles.length), 1);
        geometry.setIndex(index);
      }
      index.set(run.triangles).needsUpdate = true;
      // Three.js measures a geometry only once by itself.
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    });
    this.meshes.forEach((mesh, i) => {
      mesh.visible = i < runs.length;
    });
  }

  private mesh(i: number): Flat {
    let mesh = this.meshes[i];
    if (!mesh) {
      const material = new MeshBasicMaterial({
        map: textureOf(this.live.file),
        transparent: true,
        premultipliedAlpha: true,
        side: DoubleSide,
        depthWrite: false,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcColorFactor,
      });
      mesh = new Mesh(new BufferGeometry(), material);
      mesh.scale.set(this.size, this.size, 1);
      mesh.frustumCulled = false;
      this.meshes[i] = mesh;
      this.add(mesh);
    }
    return mesh;
  }
}

/** A geometry's list for `count` points, to be filled now. */
function put(geometry: BufferGeometry, name: string, count: number, size: number) {
  let list = geometry.getAttribute(name) as BufferAttribute | undefined;
  if (list?.count !== count) {
    list = new BufferAttribute(new Float32Array(count * size), size);
    geometry.setAttribute(name, list);
  }
  list.needsUpdate = true;
  return list;
}

/** The character inside an object built from a content file, or the object itself. */
export function rigOf(object: Object3D | undefined | null): RigObject | undefined {
  let found: RigObject | undefined;
  object?.traverse((o) => {
    if (!found && o instanceof RigObject) found = o;
  });
  return found;
}

/**
 * The character a content file's `mesh` node names, playing `node.clip` (default `idle`) on the
 * content's clock. `outfits` wears outfits; `speed` scales time.
 */
export function rigVisual(
  ctx: WorldCtx,
  node: JsonObject,
  id: string,
  file: ShippedRig,
  size = 1 / ctx.unit,
): RigObject {
  const rig = new RigObject(id, file, size);
  if (node.flipX === true || node.flip === "x") rig.scale.x = -1;
  const outfits = Array.isArray(node.outfits)
    ? node.outfits.filter((o): o is string => typeof o === "string")
    : [];
  if (outfits.length) rig.wear(outfits);
  const clip = str(node.clip) ?? "idle";
  if (!rig.play(clip)) ctx.runtime.warn(`character "${id}" has no move "${clip}"`);
  rig.timeScale = num(node.speed) ?? 1;
  // Held weakly: the game (or an edit) may have let go of it without saying so.
  const ref = new WeakRef(rig);
  const off = ctx.loop.onTick((dt) => {
    const playing = ref.deref();
    if (!playing) off();
    else if (inScene(playing)) playing.update(dt);
  });
  return rig;
}

/** Whether an object is in a scene now, not taken out of it or waiting in a pool. */
function inScene(object: Object3D): boolean {
  let top = object;
  while (top.parent) top = top.parent;
  return (top as Scene).isScene === true;
}
