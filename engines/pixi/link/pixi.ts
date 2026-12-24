/**
 * PixiJS as this link sees it. The game may run version 8 or 7, its own copy, or one whose names a
 * build made short, so a thing is known by what it has, never by its class.
 */
import type { Point } from "@daichi/kit";
import * as pack from "pixi.js";

/** `Renderer`: what draws in version 7. */
type Pixi = Partial<typeof pack> & { Renderer?: { prototype: object } };

const page = globalThis as { PIXI?: Pixi };

/** The version the game runs, as far as it is known before its script tags. */
export const version = ("VERSION" in pack ? pack.VERSION : page.PIXI?.VERSION) ?? "";

let pixi: Pixi | undefined = "Container" in pack ? pack : page.PIXI;
const waiting: ((pixi: Pixi) => void)[] = [];

// A script tag may come after this.
if (!pixi)
  Object.defineProperty(page, "PIXI", {
    configurable: true,
    enumerable: true,
    get: () => pixi,
    set(made: Pixi) {
      pixi = made;
      for (const run of waiting.splice(0)) run(made);
    },
  });

/**
 * Calls `run` with the PixiJS the game imports, or with the one a script tag leaves in the page, once
 * it is there. Never when the game's build has it inside: what PixiJS itself says (`game.ts`) is then
 * all there is.
 */
export function withPixi(run: (pixi: Pixi) => void): void {
  if (pixi) run(pixi);
  else waiting.push(run);
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Anything on the stage. */
export interface Shown {
  parent: Shown | null;
  children?: Shown[];
  visible: boolean;
  renderable: boolean;
  alpha: number;
  /** Its name in version 8; in 7 that is `name`. */
  label?: string | null;
  name?: string | null;
  /** What draws it (`sprite`, `graphics`), in version 8; a plain container has none. */
  renderPipeId?: string;
  text?: unknown;
  texture?: Picture;
  /** False for one that is only another's mask. */
  measurable?: boolean;
  /** Masks and filters, in version 8. */
  effects?: { containsPoint?(at: Point, hits: (thing: Shown, at: Point) => boolean): boolean }[];
  /** A `RenderLayer` draws things that are elsewhere on the stage. */
  renderLayerChildren?: Shown[];
  parentRenderLayer?: Shown | null;
  /** An `AnimatedSprite`. */
  animationSpeed?: number;
  playing?: boolean;
  loop?: boolean;
  position: Point;
  /** The point of it that stands at its position, and that it turns around. */
  pivot: Point;
  getBounds(): Box;
  /** Its box in its own pixels. */
  getLocalBounds(): Box;
  toLocal(at: Point): Point;
  toGlobal(at: Point): Point;
  containsPoint?(at: Point): boolean;
}

export interface Picture {
  label?: string | undefined;
  source?: { label?: string; resource?: unknown };
  frame: { x: number; y: number; width: number; height: number };
  orig: { width: number; height: number };
  trim?: { x: number; y: number; width: number; height: number } | null;
  rotate: number;
}

/** What draws the stage. */
export interface Renderer {
  canvas?: HTMLCanvasElement;
  /** Its canvas in version 7. */
  view?: HTMLCanvasElement;
  /** The size of the picture as the game counts it. */
  screen: { width: number; height: number };
  /** What it drew last in the page, not into a texture. */
  lastObjectRendered?: Shown;
  /** What it tells others: `postrender` after each picture, `destroy` at its end. */
  runners: Record<
    string,
    { add(item: object): unknown; remove(item: object): unknown } | undefined
  >;
}

export interface Application {
  stage: Shown | null;
  renderer: Renderer | null;
  ticker?: { speed: number };
  render(): void;
}

export const canvasOf = (renderer: Renderer): HTMLCanvasElement | undefined =>
  "canvas" in renderer ? renderer.canvas : renderer.view;

/** PixiJS's own classes, with their names: a bundler may call them `Text2`. */
const CLASSES = new Map<unknown, string>();
withPixi((pixi) => {
  for (const [name, made] of Object.entries(pixi))
    if (typeof made === "function" && /^[A-Z]/.test(name)) CLASSES.set(made, name);
});

/** What each kind of thing is, by what draws it, where those classes can't be reached. */
const KINDS: Record<string, string> = {
  sprite: "Sprite",
  text: "Text",
  htmlText: "HTMLText",
  bitmapText: "BitmapText",
  graphics: "Graphics",
  mesh: "Mesh",
  tilingSprite: "TilingSprite",
  nineSliceSprite: "NineSliceSprite",
  particle: "ParticleContainer",
};

/** Which of PixiJS's classes a thing is of; the game's `Hero` is a `Sprite`. */
export function typeOf(thing: Shown): string {
  for (let made: unknown = thing.constructor; made; made = Object.getPrototypeOf(made)) {
    const name = CLASSES.get(made);
    if (name) return name;
  }
  if (thing.animationSpeed !== undefined) return "AnimatedSprite";
  return KINDS[thing.renderPipeId ?? ""] ?? "Container";
}

/** The name of a class the game or a library made of one of PixiJS's, unless a build cut it short. */
function classOf(thing: Shown): string | undefined {
  if (CLASSES.has(thing.constructor)) return undefined;
  const name = thing.constructor.name.replace(/^_+|\d+$/g, "");
  return name.length > 2 && name !== typeOf(thing) ? name : undefined;
}

/** `hero` for `/assets/hero.png?v=2`. */
const short = (path: string) => /[^/]+?(?=(?:\.\w+)?(?:[?#].*)?$)/.exec(path)?.[0];

/** The picture it shows, as the game's folder has it: PixiJS names it by its whole address. */
export const pictureOf = ({ texture }: Shown): string | undefined =>
  (texture?.label || texture?.source?.label)?.replace(`${location.origin}/`, "");

export function nameOf(thing: Shown): string {
  const type = typeOf(thing);
  // Version 8 warns about `name`, which every thing there still has, and labels most things with
  // what they are.
  const own = "label" in thing ? thing.label : thing.name;
  if (own && own !== type) return own;
  const words = typeof thing.text === "string" ? thing.text.trim().split("\n")[0] : undefined;
  if (words) return words.length > 24 ? `${words.slice(0, 24)}…` : words;
  // Text draws itself into a picture that has no name worth reading.
  const picture = "text" in thing ? undefined : pictureOf(thing);
  return classOf(thing) ?? ((picture && short(picture)) || type);
}
