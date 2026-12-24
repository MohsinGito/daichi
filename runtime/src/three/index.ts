/**
 * `@daichi/runtime/three`: Daichi content in Three.js games (doc 04).
 *
 * ```ts
 * import { daichi } from "@daichi/runtime/three";
 * import content from "virtual:daichi";
 * const m = daichi.create(content, { renderer, scene, camera, uiRoot });
 * m.scene.load("arena");
 * const hud = m.ui.open("hud", { gems: 10 });
 * m.moment("hit", { at: enemy.position });
 * m.run((dt) => game.update(dt)); // or call m.update(dt) from your own loop
 * ```
 */
import type { Content } from "../core/content";
import type { DaichiRuntime } from "../core/runtime";
import { useCharacters } from "./characters";
import type { ThreeOptions } from "./game";
import { DaichiThree } from "./game";

export type { At, FeelView, MomentCtx } from "./feel";
export { FeelPlayer } from "./feel";
export type { RendererLike, ThreeOptions } from "./game";
export { DaichiThree } from "./game";
export type { TweenSpec } from "./loop";
export { Loop } from "./loop";
export { RigObject, rigOf } from "./rig";
export { ensureLight, frame, Stage } from "./stage";
export type { DaichiUserData, NodeOrigin, WorldCtx } from "./world";
export {
  applyTransform,
  buildActor,
  buildNode,
  findByOrigin,
  findNode,
  loadScene,
  SceneHandle,
} from "./world";

export const daichi = {
  /** Wraps a Three.js game: scene files, actors, DOM UI, moments, sound and the live link. */
  create(content: Content | DaichiRuntime, options: ThreeOptions): DaichiThree {
    useCharacters();
    return new DaichiThree(content, options);
  },
};
