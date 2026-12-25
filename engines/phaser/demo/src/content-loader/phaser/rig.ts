// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Rigged 2D characters in Phaser: a container of `Mesh2D`s, drawn again every frame. A content file
 * places one with a `sprite` node: `{ "type": "sprite", "character": "wren", "clip": "idle" }`.
 * What a character does is the same in every engine (`runtime/src/rig/character.ts`).
 */

import { num, str } from "../content/json";
import { character2d } from "../rig/character";
import { pictureOf } from "../rig/files";
import type { Blend } from "../rig/model";
import type { Run } from "../rig/runs";
import type { ShippedRig } from "../rig/shipped";
import Phaser from "phaser";
import type { VisualCtx, VisualSpec } from "./visuals";

const BLENDS: Record<Blend, number> = {
  normal: Phaser.BlendModes.NORMAL,
  additive: Phaser.BlendModes.ADD,
  multiply: Phaser.BlendModes.MULTIPLY,
  screen: Phaser.BlendModes.SCREEN,
};

/** The texture of a rig file, by its character and content, for every sprite of it. */
function textureOf({ textures }: Phaser.Scene, id: string, file: ShippedRig): string {
  const { image } = file.atlas;
  let h = 0;
  for (let i = 0; i < image.length; i += 97) h = (h * 31 + image.charCodeAt(i)) | 0;
  const key = `daichi-rig:${id}:${image.length}:${(h >>> 0).toString(36)}`;
  if (!textures.exists(key)) textures.addImage(key, pictureOf(file));
  return key;
}

/** Phaser's typings don't have what `Mesh2D` multiplies by yet. */
type Mesh = Phaser.GameObjects.Mesh2D & { tint: number };

/** A playing character; its origin is its feet. It moves on with the scene's update. */
export class RigSprite extends character2d(Phaser.GameObjects.Container) {
  private readonly meshes: Mesh[] = [];
  private readonly key: string;

  constructor(scene: Phaser.Scene, id: string, file: ShippedRig) {
    super(scene, 0, 0);
    this.become(id, file);
    this.key = textureOf(scene, id, file);
    const h = this.live.height;
    this.setSize(h * 0.8, h);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    });
  }

  override toRig(x: number, y: number) {
    const p = this.getWorldTransformMatrix().applyInverse(x, y);
    return { x: p.x, y: -p.y };
  }

  override toScene(x: number, y: number) {
    const p = this.getWorldTransformMatrix().transformPoint(x, -y);
    return { x: p.x, y: p.y };
  }

  /** The box of what is drawn now, in the scene (a mesh has no size of its own). */
  override getBounds(output = new Phaser.Geom.Rectangle()): Phaser.Geom.Rectangle {
    const b = this.box();
    const corners = [
      this.toScene(b.x, b.y),
      this.toScene(b.x + b.width, b.y),
      this.toScene(b.x, b.y + b.height),
      this.toScene(b.x + b.width, b.y + b.height),
    ];
    const [x, y] = [corners.map((p) => p.x), corners.map((p) => p.y)];
    const [left, top] = [Math.min(...x), Math.min(...y)];
    return output.setTo(left, top, Math.max(...x) - left, Math.max(...y) - top);
  }

  /** An actor's character is the actor to the game. */
  protected override get stand(): Phaser.GameObjects.Container {
    return this.parentContainer ?? this;
  }

  /** Beats are the scene's events, with the `sprite` they are from. */
  protected override tell(event: string, what: object): void {
    this.scene?.events.emit(event, { ...what, sprite: this.stand });
  }

  protected override show(runs: readonly Run[]): void {
    runs.forEach((run, i) => {
      const [r, g, b, a] = run.color;
      const mesh = this.mesh(i);
      mesh.setVisible(true).setBlendMode(BLENDS[run.blend]).setAlpha(a);
      mesh.tint = Phaser.Display.Color.GetColor(r * 255, g * 255, b * 255);
      const { positions, uvs, triangles } = run;
      const vertices = mesh.vertices as number[];
      for (let v = 0; v < positions.length; v += 2) {
        vertices[v * 2] = positions[v] ?? 0;
        // Phaser is y down.
        vertices[v * 2 + 1] = -(positions[v + 1] ?? 0);
        vertices[v * 2 + 2] = uvs[v] ?? 0;
        vertices[v * 2 + 3] = uvs[v + 1] ?? 0;
      }
      const indices = mesh.indices as number[];
      let at = 0;
      for (let t = 0; t < triangles.length; t += 3) {
        for (let k = 0; k < 3; k++) indices[at++] = triangles[t + k] ?? 0;
        indices[at++] = 0;
      }
    });
    for (const spare of this.meshes.slice(runs.length)) spare.setVisible(false);
  }

  private mesh(i: number): Mesh {
    let mesh = this.meshes[i];
    if (!mesh) {
      mesh = new Phaser.GameObjects.Mesh2D(this.scene, 0, 0, this.key, [], [], true) as Mesh;
      mesh.setRenderAsTriangles(true);
      this.meshes[i] = mesh;
      this.add(mesh);
    }
    return mesh;
  }

  private tick(_time: number, delta: number): void {
    if (this.active) this.advance(delta / 1000);
  }
}

/** The character inside an object built from a content file, or the object itself. */
export function rigOf(
  obj: Phaser.GameObjects.GameObject | undefined | null,
): RigSprite | undefined {
  if (obj instanceof RigSprite) return obj;
  if (!(obj instanceof Phaser.GameObjects.Container)) return undefined;
  for (const child of obj.list) {
    const rig = rigOf(child);
    if (rig) return rig;
  }
  return undefined;
}

/**
 * The character a content file's `sprite` node names, playing `node.clip` (default `idle`) with its
 * feet at the node's origin; with a `size`, fitted into the box with the feet on its bottom edge.
 * `outfits` wears outfits; `speed` scales time.
 */
export function rigVisual(
  ctx: VisualCtx,
  spec: VisualSpec,
  id: string,
  file: ShippedRig,
): RigSprite {
  const { node } = spec;
  const rig = new RigSprite(ctx.scene, id, file);
  ctx.scene.add.existing(rig);
  const outfits = Array.isArray(node.outfits)
    ? node.outfits.filter((o): o is string => typeof o === "string")
    : [];
  if (outfits.length) rig.wear(outfits);
  const clip = str(node.clip) ?? "idle";
  if (!rig.play(clip)) console.warn(`[characters] "${id}" has no move "${clip}"`);
  rig.timeScale = num(node.speed) ?? 1;
  const flip = node.flipX === true || node.flip === "x" || node.flip === "xy" ? -1 : 1;
  if (spec.size) {
    const [w, h] = spec.size;
    const k = Math.min(h / rig.live.height, w / (rig.live.height * 0.8));
    rig.setScale(k * flip, k);
    rig.setPosition(0, h / 2);
  } else if (flip < 0) rig.setScale(-1, 1);
  rig.setData("daichi:clip", `${id}.${clip}`);
  return rig;
}
