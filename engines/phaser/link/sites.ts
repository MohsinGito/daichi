/** Which objects the game's code made, and their ids in Daichi's list. */
import { madeHere } from "@daichi/kit";
import type Phaser from "phaser";

const codeIds = new WeakMap<object, string>();
let nextId = 0;

/** Notes where each object added to `scene` was made. */
export function watchSites(scene: Phaser.Scene): void {
  scene.sys.events.on("addedtoscene", (go: Phaser.GameObjects.GameObject) => {
    if (go.getData?.("daichi:name") === undefined) madeHere(go);
  });
}

/** A code-made object's id in the list, stable for the page's life. */
export function codeId(go: object, sceneKey: string): string {
  let id = codeIds.get(go);
  if (!id) {
    id = `code:${sceneKey}/${nextId++}`;
    codeIds.set(go, id);
  }
  return id;
}
