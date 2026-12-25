/** What Phaser's own objects say of a moment: what moves, what the cameras show, where things are. */
import type { Numbers, Point } from "@daichi/kit";
import type Phaser from "phaser";
import { pointToCanvas } from "./pick";

type Hideable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Visible;

/**
 * Something with an end is still on its way: a file, a tween, a camera going somewhere. A shake and
 * a flash go nowhere: they are the moment itself.
 */
export function busy(scene: Phaser.Scene): boolean {
  if (scene.load?.isLoading()) return true;
  const tweens = scene.tweens?.getTweens() ?? [];
  // One that loops for ever never gets there.
  if (tweens.some((t) => !t.isInfinite && t.loop !== -1 && !t.paused && !t.isFinished()))
    return true;
  return (scene.cameras?.cameras ?? []).some((c) =>
    [c.fadeEffect, c.panEffect, c.zoomEffect, c.rotateToEffect].some((effect) => effect?.isRunning),
  );
}

/** Where a scene's camera looks, without its shake. */
export function camera(scene: Phaser.Scene): NonNullable<Numbers["cameras"]>[number] {
  const c = scene.cameras.main;
  const shake = c.shakeEffect as unknown as { _offsetX?: number; _offsetY?: number };
  return {
    name: scene.sys.settings.key,
    x: c.scrollX - (shake._offsetX ?? 0),
    y: c.scrollY - (shake._offsetY ?? 0),
    zoom: c.zoom,
  };
}

/** The outlines physics draws. */
export function debugDrawing(scene: Phaser.Scene): Hideable[] {
  type World = { world?: { debugGraphic?: Phaser.GameObjects.Graphics } | null };
  const { physics, matter } = scene as unknown as { physics?: World; matter?: World };
  return [physics, matter].flatMap((p) => p?.world?.debugGraphic ?? []);
}

/** Where what a camera follows is in its picture, from 0 to 1 each way. */
export function followed(cam: Phaser.Cameras.Scene2D.Camera | undefined): Point | undefined {
  const target = (cam as unknown as { _follow?: Point | null } | undefined)?._follow;
  if (!cam || !target) return undefined;
  const { x, y, width, height } = cam.worldView;
  if (width <= 0 || height <= 0) return undefined;
  return { x: (target.x - x) / width, y: (target.y - y) / height };
}

interface Placed {
  getBounds: () => { centerX: number; centerY: number };
  scene?: Phaser.Scene;
  scrollFactorX?: number;
  scrollFactorY?: number;
}

/** A game object's middle in canvas pixels, through its scene's main camera. */
export function middle(thing: unknown): Point | undefined {
  const o = thing as Partial<Placed> | null;
  if (typeof o?.getBounds !== "function") return undefined;
  const { centerX, centerY } = o.getBounds();
  const cam = o.scene?.cameras?.main;
  if (!cam) return { x: centerX, y: centerY };
  // One that ignores the camera's scroll (a HUD) is placed as if it weren't scrolled.
  return pointToCanvas(
    cam,
    centerX + cam.scrollX * (1 - (o.scrollFactorX ?? 1)),
    centerY + cam.scrollY * (1 - (o.scrollFactorY ?? 1)),
  );
}
