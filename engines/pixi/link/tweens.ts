/** Whether something on the stage is still on its way somewhere. */
import * as pack from "gsap";
import type { Shown } from "./pixi";

/** GSAP, which many PixiJS games move things with: its package, or what a script tag left. */
const gsap = () => pack.gsap ?? (globalThis as Partial<typeof pack>).gsap;

const ends = (tween: pack.Tween | undefined): boolean =>
  !tween || (tween.repeat?.() !== -1 && ends(tween.parent));

/** An animation of pictures that comes to its last one. */
const isPlaying = (thing: Shown): boolean =>
  thing.visible &&
  ((!!thing.playing && thing.loop === false) || (thing.children ?? []).some(isPlaying));

export function isMoving(stage: Shown): boolean {
  const tweens = gsap()?.globalTimeline.getChildren() ?? [];
  return tweens.some((tween) => tween.isActive() && ends(tween)) || isPlaying(stage);
}
