// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * A game's rigged characters in Phaser: added by code, or placed in a content file (a `sprite`
 * node that names a `character`), which this draws as soon as the game has it.
 */
import type Phaser from "phaser";
import { str } from "../core/json";
import { RigFiles } from "../core/rigFiles";
import { RigSprite, rigOf, rigVisual } from "./rig";
import { setCharacterVisual } from "./visuals";

export class GameCharacters extends RigFiles {
  constructor(files: Record<string, () => Promise<unknown>>) {
    super(files);
    setCharacterVisual((ctx, spec) => {
      const id = str(spec.node.character) ?? "";
      const file = this.rigSoon(id, ctx.retry);
      return file && rigVisual(ctx, spec, id, file);
    });
  }

  /**
   * Adds a loaded character to `scene` with its feet at `x`, `y`, playing `idle` when it has one.
   * `play`, `queue` and `wear` drive it; it is a Phaser container.
   */
  add(scene: Phaser.Scene, id: string, x = 0, y = 0): RigSprite {
    const rig = new RigSprite(scene, id, this.rig(id));
    rig.setPosition(x, y);
    rig.play("idle");
    scene.add.existing(rig);
    return rig;
  }

  /** The character inside an actor or a scene's node, to `play` its moves. */
  of(object: Phaser.GameObjects.GameObject | undefined): RigSprite | undefined {
    return rigOf(object);
  }
}
