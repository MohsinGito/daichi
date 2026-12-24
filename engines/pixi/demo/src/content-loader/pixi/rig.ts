// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Rigged 2D characters in PixiJS: a container of meshes, drawn again every frame. What a character
 * does is the same in every engine (`runtime/src/rig/character.ts`).
 */

import { character2d } from "../rig/character";
import { pictureOf, RigFiles } from "../rig/files";
import type { Blend } from "../rig/model";
import type { Run } from "../rig/runs";
import type { ShippedRig } from "../rig/shipped";
import {
  type BLEND_MODES,
  Container,
  type ContainerOptions,
  type DestroyOptions,
  ImageSource,
  Mesh,
  MeshGeometry,
  Texture,
  Ticker,
} from "pixi.js";

const BLENDS: Record<Blend, BLEND_MODES> = {
  normal: "normal",
  additive: "add",
  multiply: "multiply",
  screen: "screen",
};

const textures = new WeakMap<ShippedRig, Texture>();

function textureOf(file: ShippedRig, label: string): Texture {
  const made = textures.get(file);
  if (made) return made;
  const source = new ImageSource({ resource: pictureOf(file), autoGenerateMipmaps: true });
  const texture = new Texture({ source, label });
  textures.set(file, texture);
  return texture;
}

/**
 * A playing character: a container with its feet at 0, 0. It moves on by itself while it has a
 * parent. Its places are global ones, as `event.global` is.
 */
export class RigSprite extends character2d(Container) {
  /** `false`: the game calls `update(ticker)` itself, as with an `AnimatedSprite`. */
  autoUpdate = true;
  private readonly art = new Container<Mesh<MeshGeometry>>();

  constructor(id: string, file: ShippedRig, options: ContainerOptions = {}) {
    super({ label: id, ...options });
    this.become(id, file);
    // Its art is y up.
    this.art.scale.y = -1;
    this.addChild(this.art);
    this.on("added", () => Ticker.shared.add(this.tick, this));
    this.on("removed", () => Ticker.shared.remove(this.tick, this));
  }

  /** Moves on by the ticker's last frame and draws what it looks like then. */
  update(ticker: Ticker): void {
    this.advance(ticker.deltaMS / 1000);
  }

  override toRig(x: number, y: number) {
    return this.art.toLocal({ x, y });
  }

  override toScene(x: number, y: number) {
    return this.art.toGlobal({ x, y });
  }

  override destroy(options?: DestroyOptions): void {
    for (const mesh of this.art.children) mesh.geometry.destroy(true);
    this.art.destroy({ children: true });
    super.destroy(options);
  }

  protected override tell(event: string, what: object): void {
    this.emit(event, what);
  }

  protected override show(runs: readonly Run[]): void {
    const { children } = this.art;
    runs.forEach((run, i) => {
      const { positions, uvs, triangles: indices } = run;
      let mesh = children[i];
      if (mesh) Object.assign(mesh.geometry, { positions, uvs, indices });
      else {
        const geometry = new MeshGeometry({ positions, uvs, indices });
        mesh = new Mesh({ geometry, texture: textureOf(this.live.file, this.character) });
        this.art.addChild(mesh);
      }
      const [r, g, b, a] = run.color;
      mesh.visible = true;
      mesh.blendMode = BLENDS[run.blend];
      mesh.tint = [r, g, b];
      mesh.alpha = a;
    });
    for (const spare of children.slice(runs.length)) spare.visible = false;
  }

  private tick(ticker: Ticker): void {
    if (this.autoUpdate) this.update(ticker);
  }
}

/** The characters of a game. */
export class GameCharacters extends RigFiles {
  /**
   * A loaded character playing `idle` when it has one, for the game to add to a container.
   * `options` are a container's: `{ x: 100, y: 300, scale: 0.5 }`.
   */
  make(id: string, options?: ContainerOptions): RigSprite {
    const rig = new RigSprite(id, this.rig(id), options);
    rig.play("idle");
    rig.advance(0);
    return rig;
  }
}
