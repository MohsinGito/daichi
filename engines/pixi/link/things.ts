/** What is in the game, where it is in the picture, and what is at a point of it. */
import { madeBy, type Point, type Thing } from "@daichi/kit";
import type { Rect } from "@daichi/runtime/content/layout";
import { canvasOf, nameOf, type Renderer, type Shown, typeOf } from "./pixi";

const ids = new WeakMap<object, string>();
let count = 0;

function idOf(thing: Shown): string {
  let id = ids.get(thing);
  if (!id) {
    count += 1;
    id = `pixi:${count}`;
    ids.set(thing, id);
  }
  return id;
}

/** One of Daichi's 2D characters (`loader/rig.ts`): one thing, whatever it is drawn with. */
const isCharacter = (thing: Shown) => "character" in thing && "live" in thing;

const inside = (thing: Shown) => (isCharacter(thing) ? [] : (thing.children ?? []));

/** Everything on the stage, a thing before what is in it. */
function* everything(stage: Shown): Generator<Shown> {
  for (const thing of inside(stage)) {
    yield thing;
    yield* everything(thing);
  }
}

export function listOf(stage: Shown): Thing[] {
  return [...everything(stage)].map((thing) => {
    const code = madeBy(thing);
    return {
      id: idOf(thing),
      name: nameOf(thing),
      type: isCharacter(thing) ? "Character" : typeOf(thing),
      ...(thing.parent && thing.parent !== stage && { parent: idOf(thing.parent) }),
      visible: thing.visible && thing.renderable,
      ...(code && { source: { code } }),
    };
  });
}

export function thingOf(stage: Shown, id: string): Shown | undefined {
  for (const thing of everything(stage)) if (ids.get(thing) === id) return thing;
  return undefined;
}

/** How many CSS pixels of the canvas one pixel of the game takes. */
export function scaleOf(renderer: Renderer): Point {
  const box = canvasOf(renderer)?.getBoundingClientRect();
  const { width, height } = renderer.screen;
  return { x: (box?.width ?? 0) / (width || 1), y: (box?.height ?? 0) / (height || 1) };
}

/** Whether nothing above it hides it. */
const isShown = (thing: Shown | null): boolean =>
  !thing || (thing.visible && thing.renderable && isShown(thing.parent));

/** Where a thing is on the canvas, in CSS pixels; nothing for one that draws nothing. */
export function rectOf(renderer: Renderer, thing: Shown): Rect | undefined {
  if (thing.measurable === false || !isShown(thing)) return undefined;
  const { x, y, width, height } = thing.getBounds();
  if (width <= 0 && height <= 0) return undefined;
  const by = scaleOf(renderer);
  return { x: x * by.x, y: y * by.y, w: width * by.x, h: height * by.y };
}

export function rectsOf(
  renderer: Renderer,
  stage: Shown,
  only: readonly string[] | undefined,
): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  for (const thing of everything(stage)) {
    const id = idOf(thing);
    const rect = !only || only.includes(id) ? rectOf(renderer, thing) : undefined;
    if (rect) out[id] = rect;
  }
  return out;
}

// --- picking -----------------------------------------------------------------------------------

/** `thing` and what is in it, the furthest back first, as PixiJS draws them. */
function* asDrawn(thing: Shown, layer?: Shown): Generator<Shown> {
  yield thing;
  for (const one of thing.renderLayerChildren ?? []) yield* asDrawn(one, thing);
  for (const one of thing.children ?? [])
    if (!one.parentRenderLayer || one.parentRenderLayer === layer) yield* asDrawn(one, layer);
}

const pixel = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
/** Less of a picture's pixel than this isn't seen (of 255). */
const SEEN = 16;

/** Whether the picture of a sprite has something at `at`, a place in the sprite. */
function isPainted(thing: Shown, at: Point): boolean {
  const { texture, renderPipeId } = thing;
  const resource = texture?.source?.resource;
  const canRead = resource instanceof HTMLImageElement || resource instanceof ImageBitmap;
  if (renderPipeId !== "sprite" || !texture || !canRead || !pixel || texture.rotate) return true;
  const { frame, orig, trim } = texture;
  const { anchor } = thing as unknown as { anchor: Point };
  const x = at.x + anchor.x * orig.width - (trim?.x ?? 0);
  const y = at.y + anchor.y * orig.height - (trim?.y ?? 0);
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return false;
  pixel.clearRect(0, 0, 1, 1);
  pixel.drawImage(resource, frame.x + x, frame.y + y, 1, 1, 0, 0, 1, 1);
  return (pixel.getImageData(0, 0, 1, 1).data[3] ?? 255) >= SEEN;
}

/** Whether a thing itself, not what is in it, is at a point of the stage's picture. */
function isAt(thing: Shown, at: Point): boolean {
  if (!thing.containsPoint) return false;
  const own = thing.toLocal(at);
  // Version 7 asks with a point of the picture.
  return thing.containsPoint("effects" in thing ? own : at) && isPainted(thing, own);
}

const hits = (thing: Shown, at: Point): boolean =>
  isAt(thing, at) || (thing.children ?? []).some((one) => hits(one, at));

/** Whether nothing above it hides that point of it: a mask, or being seen through. */
function isSeen(thing: Shown | null, at: Point): boolean {
  if (!thing) return true;
  if (!thing.visible || !thing.renderable || thing.alpha <= 0) return false;
  for (const mask of thing.effects ?? [])
    if (mask.containsPoint && !mask.containsPoint(at, hits)) return false;
  return isSeen(thing.parent, at);
}

/**
 * The thing the user means at a point of the canvas (CSS pixels): what is in front there, or for a
 * part some library made, what the game's code made it with.
 */
export function pick(renderer: Renderer, stage: Shown, x: number, y: number): string | undefined {
  const by = scaleOf(renderer);
  const at = { x: x / (by.x || 1), y: y / (by.y || 1) };
  const front = [...asDrawn(stage)]
    .reverse()
    .find((thing) => thing.measurable !== false && isAt(thing, at) && isSeen(thing, at));
  if (!front) return undefined;
  let whole = front;
  let made: Shown | undefined;
  for (let thing: Shown | null = front; thing && thing !== stage; thing = thing.parent) {
    if (isCharacter(thing)) whole = thing;
    if (madeBy(thing)) made ??= thing;
  }
  return idOf(isCharacter(whole) ? whole : (made ?? whole));
}
