/**
 * A game's rigged characters in Three.js: made by code, or placed in a content file (a `mesh` node
 * that names a `character`), which this draws as soon as the game has it.
 */

import { str } from "@daichi/runtime/content/json";
import { RigFiles } from "@daichi/runtime/rig/files";
import { Group, type Object3D } from "three";
import { RigObject, rigOf, rigVisual } from "./rig";
import { setCharacterHolder } from "./world";

export class GameCharacters extends RigFiles {
  constructor(files: Record<string, () => Promise<unknown>>) {
    super(files);
    setCharacterHolder((ctx, node) => {
      const id = str(node.character) ?? "";
      const holder = new Group();
      const draw = () => {
        const file = this.rigSoon(id, draw);
        if (file) holder.add(rigVisual(ctx, node, id, file));
      };
      draw();
      return holder;
    });
  }

  /**
   * A loaded character playing `idle` when it has one, feet at its origin; add it to the scene and
   * call its `update(dt)` each frame. `size`: world units per pixel of its art.
   */
  make(id: string, size = 0.01): RigObject {
    const rig = new RigObject(id, this.rig(id), size);
    rig.play("idle");
    return rig;
  }

  /** The character inside an actor or one of its parts, to `play` its moves. */
  of(object: Object3D | undefined): RigObject | undefined {
    return rigOf(object);
  }
}
