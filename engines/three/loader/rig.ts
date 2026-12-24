/**
 * Rigged 2D characters in Three.js: the character's `<id>.rig.json` drawn as one dynamic mesh
 * (positions, UVs and colours rebuilt each update) on the XY plane, facing +z, feet at the
 * object's origin. A content file places one with a `mesh` node:
 * `{ "type": "mesh", "character": "wren", "clip": "idle" }`. Beats fire as its moves play: moments
 * and sounds are played (`content/beats.ts`), every beat is a `daichi:beat` event on the object, and
 * `signal` beats are `daichi:signal`.
 */

import { beat } from "@daichi/runtime/content/beats";
import type { JsonObject } from "@daichi/runtime/content/json";
import { num, str } from "@daichi/runtime/content/json";
import { type BeatEvent, type LivePlayOptions, LiveRig } from "@daichi/runtime/rig/live";
import type { Blend } from "@daichi/runtime/rig/model";
import type { ShippedRig } from "@daichi/runtime/rig/shipped";
import {
  AdditiveBlending,
  type Blending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MultiplyBlending,
  NormalBlending,
  type Object3D,
  type Scene,
  Sphere,
  SRGBColorSpace,
  Texture,
  Vector3,
} from "three";
import type { WorldCtx } from "./world";

const point = new Vector3();
const textures = new WeakMap<ShippedRig, Texture>();

function atlasTexture(file: ShippedRig): Texture {
  let tex = textures.get(file);
  if (tex) return tex;
  tex = new Texture();
  tex.colorSpace = SRGBColorSpace;
  // Our UVs run top-down, as the image does.
  tex.flipY = false;
  textures.set(file, tex);
  if (typeof Image !== "undefined") {
    const img = new Image();
    img.onload = () => {
      const t = tex as Texture;
      t.image = img;
      t.needsUpdate = true;
    };
    img.src = file.atlas.image;
  }
  return tex;
}

const BLENDING: Record<Blend, Blending> = {
  normal: NormalBlending,
  additive: AdditiveBlending,
  multiply: MultiplyBlending,
  screen: NormalBlending,
};

/**
 * A playing character. `play`, `queue` and `wear` drive it; `update(dt)` moves it on, like an
 * animation mixer (one a content file placed is moved on by the content loader's clock).
 */
export class RigObject extends Group {
  readonly character: string;
  readonly live: LiveRig;
  /** Playback speed (1 = authored). */
  timeScale = 1;
  /** On its own, not as `geometry` here: Three.js would measure and pick this group by that. */
  private readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly box = new Box3();
  private readonly sphere = new Sphere();
  private capacity = 0;
  private positions = new Float32Array(0);
  private uvs = new Float32Array(0);
  private colors = new Float32Array(0);
  private indices = new Uint32Array(0);

  /** `size`: world units per pixel of the character's art. */
  constructor(character: string, file: ShippedRig, size: number) {
    super();
    this.name = character;
    this.character = character;
    this.live = new LiveRig(file);
    const material = new MeshBasicMaterial({
      map: atlasTexture(file),
      transparent: true,
      vertexColors: true,
      side: DoubleSide,
      depthWrite: false,
    });
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.geometry.boundingBox = this.box;
    this.mesh.geometry.boundingSphere = this.sphere;
    this.mesh.scale.set(size, size, 1);
    this.mesh.frustumCulled = false;
    this.add(this.mesh);
    this.live.onBeat((e) => this.beat(e));
    this.update(0);
  }

  /** Plays a move by name (crossfades 0.1 s). False when the rig has no such move. */
  play(name: string, options: LivePlayOptions = {}): boolean {
    return this.live.play(name, options);
  }

  /** Plays a move after the current one ends (back to `idle` after an attack). */
  queue(name: string, options: LivePlayOptions = {}): this {
    this.live.queue(name, options);
    return this;
  }

  /** Wears outfits over the base. */
  wear(outfits: string[]): this {
    this.live.wear(outfits);
    return this;
  }

  /** Lets go of what it holds on the graphics card, once the game is done with it. */
  override dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private beat(e: BeatEvent): void {
    const send = (type: string, what: object) =>
      this.dispatchEvent({ type, character: this.character, ...what } as never);
    send("daichi:beat", { beat: e });
    if (e.kind === "moment") beat({ moment: e.value, at: this });
    else if (e.kind === "sound") beat({ sound: e.value, at: this });
    else if (e.kind === "signal")
      send("daichi:signal", {
        signal: e.value,
        move: e.move,
        ...(e.data !== undefined ? { data: e.data } : {}),
      });
  }

  private grow(verts: number, tris: number): void {
    if (verts <= this.capacity && tris * 3 <= this.indices.length) return;
    const { geometry } = this.mesh;
    this.capacity = Math.max(verts, this.capacity * 2, 64);
    this.positions = new Float32Array(this.capacity * 3);
    this.uvs = new Float32Array(this.capacity * 2);
    this.colors = new Float32Array(this.capacity * 4);
    this.indices = new Uint32Array(Math.max(tris * 3, this.indices.length * 2, 192));
    geometry.setAttribute("position", new BufferAttribute(this.positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new BufferAttribute(this.colors, 4));
    geometry.setIndex(new BufferAttribute(this.indices, 1));
  }

  /** Moves on by `dt` seconds and draws what it looks like then. */
  update(dt: number): void {
    const list = this.live.update(Math.min(0.1, dt * this.timeScale));
    let verts = 0;
    let tris = 0;
    let blend: Blend = "normal";
    for (const c of list) {
      if (c.kind !== "draw") continue;
      verts += c.positions.length / 2;
      tris += c.triangles.length / 3;
      if (c.blend !== "normal") blend = c.blend;
    }
    this.grow(verts, tris);
    const { positions, uvs, colors, indices } = this;
    const { geometry, material } = this.mesh;
    let v = 0;
    let t = 0;
    for (const c of list) {
      if (c.kind !== "draw") continue;
      const n = c.positions.length / 2;
      const [r, g, b, a] = c.color;
      for (let i = 0; i < n; i++) {
        positions[(v + i) * 3] = c.positions[i * 2] ?? 0;
        positions[(v + i) * 3 + 1] = c.positions[i * 2 + 1] ?? 0;
        positions[(v + i) * 3 + 2] = 0;
        uvs[(v + i) * 2] = c.uvs[i * 2] ?? 0;
        uvs[(v + i) * 2 + 1] = c.uvs[i * 2 + 1] ?? 0;
        colors.set([r, g, b, a], (v + i) * 4);
      }
      for (let j = 0; j < c.triangles.length; j++) indices[t + j] = v + (c.triangles[j] ?? 0);
      v += n;
      t += c.triangles.length;
    }
    // One mesh, one blend: the body's (pieces that add light are rare on bodies).
    material.blending = BLENDING[blend];
    for (const name of ["position", "uv", "color"]) {
      const attr = geometry.getAttribute(name);
      if (attr) attr.needsUpdate = true;
    }
    const index = geometry.getIndex();
    if (index) index.needsUpdate = true;
    geometry.setDrawRange(0, t);
    // Three.js measures a geometry once, with the room it has to spare; this is what is drawn now.
    this.box.makeEmpty();
    for (let i = 0; i < v; i++) this.box.expandByPoint(point.fromArray(positions, i * 3));
    this.box.getBoundingSphere(this.sphere);
  }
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
