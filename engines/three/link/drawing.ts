/**
 * What the game draws its picture with: which renderer, scene and camera. Three calls a scene's
 * `onBeforeRender` with them each time it draws one, so nothing is asked of the game, and a game
 * that goes on to another scene or camera is followed.
 */
import { type Camera, Scene } from "three";
import type { RendererLike } from "../loader/util";

export interface Drawing {
  renderer: RendererLike;
  scene: Scene;
  camera: Camera;
  /** Draws the same again. Missing where it takes more than one pass (effects over the picture). */
  again?: () => void;
}

/** One scene drawn, into a texture (`target`) or onto the canvas. */
interface Pass {
  renderer: RendererLike;
  scene: Scene;
  camera: Camera;
  target: unknown;
}

type BeforeRender = (
  this: Scene,
  renderer: RendererLike,
  scene: Scene,
  camera: Camera,
  target: unknown,
) => void;

/**
 * Follows what the page draws. `onRenderer` runs after the first frame of each renderer the game
 * makes; from then on `now()` is what its newest frame was drawn with.
 */
export function followDrawing(onRenderer: (now: () => Drawing) => void): void {
  let renderer: RendererLike | undefined;
  let passes: Pass[] = [];
  let drawing = false;

  const now = (): Drawing => {
    const [first] = passes as [Pass];
    const main = passes.find((p) => !p.target) ?? first;
    const { renderer, scene, camera } = main;
    const once = passes.length === 1 && !main.target;
    return {
      renderer,
      scene,
      camera,
      ...(once && { again: () => renderer.render(scene, camera) }),
    };
  };

  const proto = Scene.prototype as unknown as { onBeforeRender: BeforeRender };
  const before = proto.onBeforeRender;
  proto.onBeforeRender = function (by, scene, camera, target) {
    before.call(this, by, scene, camera, target);
    // The one in the page: a second one draws a map or a preview beside it.
    if (!by.domElement?.isConnected) return;
    if (by !== renderer && renderer?.domElement.isConnected) return;
    const isNew = by !== renderer;
    renderer = by;
    if (!drawing) {
      drawing = true;
      passes = [];
      // A game draws its whole frame in one go.
      queueMicrotask(() => {
        drawing = false;
      });
    }
    passes.push({ renderer: by, scene: this, camera, target });
    if (isNew) queueMicrotask(() => onRenderer(now));
  };
}
