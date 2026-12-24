/**
 * What's on screen and where, for the link's hooks and the editor: everything the game's code and
 * its content files made, and every part of the open screens, with its rect in canvas pixels, its
 * id in the list, and the file + JSON pointer or the line an edit goes to. Picking finds the
 * topmost one under a point.
 */
import type { Point } from "@daichi/kit";
import { partFile, partId } from "@daichi/kit/screens";
import { fileOf } from "@daichi/runtime/content/content";
import type { Rect } from "@daichi/runtime/content/layout";
import type Phaser from "phaser";
import type { LayoutHandle } from "../loader/ui";
import type { NodeOrigin } from "../loader/world";
import type { DaichiGame, DaichiScene } from "./plugin";
import { codeId, siteOf } from "./sites";

export interface UiTarget {
  kind: "ui";
  id: string;
  rect: Rect;
  scene: DaichiScene;
  layout: LayoutHandle;
  trail: string;
  /** Unset for nodes built by `repeat` (no file of their own). */
  source?: NodeOrigin;
  group: boolean;
}

export interface WorldTarget {
  kind: "world";
  id: string;
  rect: Rect;
  scene: DaichiScene;
  /** The built object: a node's Container, or a one-part actor's Image or Text. */
  holder: Phaser.GameObjects.GameObject;
  source: NodeOrigin;
  depth: number;
}

/**
 * An object made by plain game code (doc 25 Part A), traced to its call site. A code-made
 * container's parts are targets of their own, as a scene's nodes are.
 */
export interface CodeTarget {
  kind: "code";
  id: string;
  rect: Rect;
  scene: DaichiScene;
  object: Phaser.GameObjects.GameObject;
  /** `src/scenes/Level.ts:2:14`; unset when the trace missed it ("untraced"). */
  site?: string;
  /** Draw order in the scene, parts of containers included (higher draws on top). */
  order: number;
}

export type Target = UiTarget | WorldTarget | CodeTarget;

type GameObject = Phaser.GameObjects.GameObject;

/** What a container or a layer holds. */
export function partsOf(go: GameObject): GameObject[] {
  const { list } = go as { list?: unknown };
  return Array.isArray(list) ? list : [];
}

const worldIds = new WeakMap<object, string>();
const holders = new Map<string, WeakRef<object>>();

/**
 * A Daichi-built object's id: its `file#pointer`, then `~2`, `~3`… for other live objects built
 * from the same place (an actor placed twice), so each one selects alone. Kept for the object's
 * life; a destroyed object's id is free again.
 */
export function worldId(origin: NodeOrigin, go: object): string {
  const known = worldIds.get(go);
  if (known) return known;
  const base = `${origin.file}#${origin.pointer}`;
  let id = base;
  for (let n = 2; ; n++) {
    const holder = holders.get(id)?.deref() as { scene?: unknown } | undefined;
    if (!holder?.scene) break;
    id = `${base}~${n}`;
  }
  holders.set(id, new WeakRef(go));
  worldIds.set(go, id);
  return id;
}

/**
 * The world rect a camera shows, from its scroll, zoom and origin now, as Phaser draws it: a
 * world point lands at `origin + zoom × (point − scroll − origin)`, the origin being
 * `originX × width` (the middle by default; a game may zoom from the top left). Phaser's own
 * `worldView` ignores the origin and is only updated when the camera renders.
 */
export function viewOf(cam: Phaser.Cameras.Scene2D.Camera): Rect {
  const w = cam.width / cam.zoom;
  const h = cam.height / cam.zoom;
  return {
    x: cam.scrollX + cam.originX * (cam.width - w),
    y: cam.scrollY + cam.originY * (cam.height - h),
    w,
    h,
  };
}

/** A world point in canvas pixels through a camera. */
export function pointToCanvas(cam: Phaser.Cameras.Scene2D.Camera, x: number, y: number): Point {
  const v = viewOf(cam);
  return { x: (x - v.x) * cam.zoom + cam.x, y: (y - v.y) * cam.zoom + cam.y };
}

/** A world rect in canvas pixels through a camera. */
export function toCanvas(cam: Phaser.Cameras.Scene2D.Camera, r: Rect): Rect {
  const z = cam.zoom;
  const p = pointToCanvas(cam, r.x, r.y);
  return {
    x: p.x,
    y: p.y,
    w: r.w * z,
    h: r.h * z,
  };
}

const DEFAULT_BOX = 32;

/** The box a node takes by its own `size` (or a small default one), outline included. */
function ownBox(c: Phaser.GameObjects.Container): [number, number] {
  const [w, h] = (c.getData("daichi:box") as [number, number] | undefined) ?? [
    DEFAULT_BOX,
    DEFAULT_BOX,
  ];
  // A shape's outline is drawn centred on its edge: half of it lies outside the size.
  let pad = 0;
  for (const child of c.list) pad = Math.max(pad, Number(child.getData?.("daichi:pad")) || 0);
  return [w + pad * 2, h + pad * 2];
}

/**
 * A built node's world-space box: images and text by their bounds, shapes and emitters by the
 * node's `size` (or a small default box), children included.
 */
export function worldBounds(go: Phaser.GameObjects.GameObject): Rect | undefined {
  const c = go as Phaser.GameObjects.Container;
  if (!Array.isArray(c.list)) {
    // A one-part actor: the object's own bounds.
    const o = go as Phaser.GameObjects.GameObject & { getBounds?: () => Phaser.Geom.Rectangle };
    const b = o.getBounds?.();
    return b && (b.width > 0 || b.height > 0)
      ? { x: b.x, y: b.y, w: b.width, h: b.height }
      : undefined;
  }
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  const add = (r: Rect) => {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  };
  let own = false;
  for (const child of c.list) {
    const sub = child as Phaser.GameObjects.Container;
    if (Array.isArray(sub.list) && sub.getData?.("daichi:name") !== undefined) {
      if (!sub.visible) continue;
      const b = worldBounds(sub);
      if (b) add(b);
      continue;
    }
    const type = child.type;
    const bounded = child as unknown as { getBounds?: () => Phaser.Geom.Rectangle };
    if (type !== "Graphics" && type !== "ParticleEmitter" && bounded.getBounds) {
      const b = bounded.getBounds();
      if (b.width > 0 || b.height > 0) {
        add({ x: b.x, y: b.y, w: b.width, h: b.height });
        continue;
      }
    }
    own = true;
  }
  if (own || c.list.length === 0) {
    const box = ownBox(c);
    const m = c.getWorldTransformMatrix();
    for (const [sx, sy] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ] as const) {
      const p = m.transformPoint(box[0] * sx, box[1] * sy);
      add({ x: p.x, y: p.y, w: 0, h: 0 });
    }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : undefined;
}

/**
 * A scene's top-level objects made by game code: not Daichi-built nodes, the editor's overlay, a
 * Daichi scene's stage or a UI root. Code-made containers count as one object.
 */
export function codeObjects(scene: Phaser.Scene): GameObject[] {
  return scene.children.list.filter(
    (go) =>
      !go.getData?.("daichi:editor") &&
      !go.getData?.("daichi:origin") &&
      go.getData?.("daichi:name") === undefined &&
      go.getData?.("daichi:scene") === undefined &&
      go.getData?.("daichi:stage") !== true &&
      go.getData?.("daichi:screen") !== true,
  );
}

/** The object code made that has this id in the list: drawn or not, with a box or not. */
export function codeObject(g: DaichiGame, id: string): GameObject | undefined {
  for (const { phaserScene } of shownScenes(g)) {
    const { key } = phaserScene.sys.settings;
    const within = (list: GameObject[]): GameObject | undefined => {
      for (const go of list) {
        if (go.getData?.("daichi:origin")) continue;
        const found = codeId(go, key) === id ? go : within(partsOf(go));
        if (found) return found;
      }
      return undefined;
    };
    const found = within(codeObjects(phaserScene));
    if (found) return found;
  }
  return undefined;
}

/**
 * The scenes the player sees now, bottom to top: drawn (visible) and running or paused. A game's
 * sleeping or hidden scenes (a boot scene, a menu under the current screen) aren't on screen.
 */
export function shownScenes(g: DaichiGame): DaichiScene[] {
  const manager = g.phaserGame.scene;
  return [...g.scenes]
    .filter((s) => {
      const sys = s.phaserScene.sys;
      return sys.settings.visible && (sys.isActive() || sys.isPaused());
    })
    .sort((a, b) => manager.getIndex(a.phaserScene) - manager.getIndex(b.phaserScene));
}

type Shown = GameObject & {
  getBounds?: () => Phaser.Geom.Rectangle;
  visible?: boolean;
  alpha?: number;
  scrollFactorX?: number;
  scrollFactorY?: number;
};

/** Drawn now: visible, not see-through, and not an input-only zone. */
function drawn(go: Shown): boolean {
  return go.active && go.visible !== false && go.alpha !== 0 && go.type !== "Zone";
}

/** How far a thing goes with the camera: a container's part by its own share of the container's. */
interface Scroll {
  x: number;
  y: number;
}
const scrollOf = (go: Shown, within: Scroll = { x: 1, y: 1 }): Scroll => ({
  x: within.x * (go.scrollFactorX ?? 1),
  y: within.y * (go.scrollFactorY ?? 1),
});

/** A code-made object's box in canvas pixels, if it has one. */
function codeRect(go: Shown, cam: Phaser.Cameras.Scene2D.Camera, scroll: Scroll): Rect | undefined {
  if (!go.getBounds) return undefined;
  const b = go.getBounds();
  if (!(b.width > 0 || b.height > 0)) return undefined;
  // `getBounds` is in world space; an object that scrolls less than the camera sits further on.
  const sx = cam.scrollX * (1 - scroll.x);
  const sy = cam.scrollY * (1 - scroll.y);
  return toCanvas(cam, { x: b.x + sx, y: b.y + sy, w: b.width, h: b.height });
}

/** Whether to measure it: `only` some, or everything. */
type Wanted = (id: string) => boolean;

/**
 * Every code-made object on screen with a box: each shown scene's top-level objects and, as in a
 * scene, the parts of its containers and layers, in draw order.
 */
function codeTargets(g: DaichiGame, wanted: Wanted): CodeTarget[] {
  const out: CodeTarget[] = [];
  for (const scene of shownScenes(g)) {
    const ps = scene.phaserScene;
    const cam = ps.cameras.main;
    const key = ps.sys.settings.key;
    let order = 0;
    const walk = (go: Shown, within?: Scroll) => {
      // An actor the code put in its container is content: a world target, not a code one.
      if (!drawn(go) || go.getData?.("daichi:origin")) return;
      const id = codeId(go, key);
      const scroll = scrollOf(go, within);
      const rect = wanted(id) ? codeRect(go, cam, scroll) : undefined;
      if (rect) {
        const site = siteOf(go);
        const made = { kind: "code", id, rect, scene, object: go, order: order++ } as const;
        out.push({ ...made, ...(site ? { site } : {}) });
      }
      for (const part of partsOf(go)) walk(part, scroll);
    };
    for (const go of codeObjects(ps)) walk(go);
  }
  return out;
}

/** Everything on screen that a content file made, with the depth of each in its actor. */
function worldTargets(g: DaichiGame, wanted: Wanted): WorldTarget[] {
  const out: WorldTarget[] = [];
  for (const scene of shownScenes(g)) {
    const cam = scene.phaserScene.cameras.main;
    const walk = (go: GameObject, depth: number) => {
      const source = go.getData?.("daichi:origin") as NodeOrigin | undefined;
      if (source && go.active) {
        const id = worldId(source, go);
        const box = wanted(id) ? worldBounds(go) : undefined;
        if (box)
          out.push({
            kind: "world",
            id,
            rect: toCanvas(cam, box),
            scene,
            holder: go,
            source,
            depth,
          });
      }
      if ((go as Shown).visible !== false) for (const part of partsOf(go)) walk(part, depth + 1);
    };
    for (const go of scene.phaserScene.children.list)
      if (!go.getData?.("daichi:editor")) walk(go, 0);
  }
  return out;
}

function uiTargets(g: DaichiGame): UiTarget[] {
  const out: UiTarget[] = [];
  for (const scene of shownScenes(g))
    for (const layout of scene.screens())
      for (const part of layout.laidOut()) {
        const rect = part.visible ? layout.screenRect(part.trail) : undefined;
        if (!rect) continue;
        out.push({
          kind: "ui",
          id: partId(layout.id, part.trail),
          rect,
          scene,
          layout,
          trail: part.trail,
          ...(part.pointer !== undefined
            ? {
                source: {
                  file: partFile(g.page.content, layout.id, part),
                  pointer: part.pointer,
                },
              }
            : {}),
          group: part.type === "group" || part.type === "stack",
        });
      }
  return out;
}

/** Everything in the game's scenes, bottom to top, without the screens. */
export function things(g: DaichiGame, only?: readonly string[]): (CodeTarget | WorldTarget)[] {
  const wanted: Wanted = only ? (id) => only.includes(id) : () => true;
  return [...codeTargets(g, wanted), ...worldTargets(g, wanted)];
}

/** Everything the editor can select, bottom to top. */
export function targets(g: DaichiGame): Target[] {
  return [...things(g), ...uiTargets(g)];
}

/** The content file this page shows alone. */
export function editedFile(g: DaichiGame): string | undefined {
  const { mode, scene, id } = g.page.mode;
  const { content } = g.page;
  if (mode === "scene" && scene) return fileOf(content, "scene", scene);
  if (mode === "actor" && id) return fileOf(content, "actor", id);
  if (mode === "layout" && id) return fileOf(content, "layout", id);
  return undefined;
}

function inside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;
}

/** Less of a picture's pixel than this isn't seen (of 255). */
const SEEN = 16;

/** Whether a thing without parts is drawn at a point of the world; a picture by its pixels. */
function drawnAt(go: Shown, x: number, y: number): boolean {
  const o = go as unknown as Phaser.GameObjects.Image;
  if (!o.getBounds || go.type === "Mesh2D") return false;
  const p = o.getWorldTransformMatrix().applyInverse(x, y);
  const px = p.x + o.displayOriginX;
  const py = p.y + o.displayOriginY;
  if (!(px >= 0 && py >= 0 && px <= o.width && py <= o.height)) return false;
  const image = o.frame?.source?.image;
  const isPicture = o.type === "Image" || o.type === "Sprite";
  if (!isPicture || !(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement))
    return true;
  const alpha = o.scene.textures.getPixelAlpha(
    o.flipX ? o.width - px : px,
    o.flipY ? o.height - py : py,
    o.texture.key,
    o.frame.name,
  );
  return (alpha ?? 0) >= SEEN;
}

/** Whether what is drawn by parts without a box of their own is at a point: a shape, an emitter,
 * a rigged character's meshes. */
function partsDrawnAt(go: GameObject, x: number, y: number): boolean {
  const c = go as Phaser.GameObjects.Container;
  const has = (...types: string[]) => c.list.some(({ type }) => types.includes(type));
  if (has("Mesh2D")) return c.getBounds().contains(x, y);
  if (!has("Graphics", "ParticleEmitter") || c.getData("daichi:name") === undefined) return false;
  const [w, h] = ownBox(c);
  const p = c.getWorldTransformMatrix().applyInverse(x, y);
  return Math.abs(p.x) <= w / 2 && Math.abs(p.y) <= h / 2;
}

/** The targets seen at a canvas point, front to back: what is drawn there, by its own target. */
function seenAt(all: readonly (WorldTarget | CodeTarget)[], x: number, y: number): Target[] {
  const of = new Map<GameObject, Target>();
  for (const t of all) of.set(t.kind === "world" ? t.holder : t.object, t);
  const out: Target[] = [];
  const index = (s: Phaser.Scene) => s.game.scene.getIndex(s);
  const scenes = [...new Set(all.map((t) => t.scene.phaserScene))];
  for (const scene of scenes.sort((a, b) => index(b) - index(a))) {
    const cam = scene.cameras.main;
    const v = viewOf(cam);
    const at = { x: (x - cam.x) / cam.zoom + v.x, y: (y - cam.y) / cam.zoom + v.y };
    const walk = (go: Shown, target?: Target, within?: Scroll) => {
      if (!drawn(go) || go.getData?.("daichi:editor")) return;
      const own = of.get(go) ?? target;
      const scroll = scrollOf(go, within);
      const wx = at.x - cam.scrollX * (1 - scroll.x);
      const wy = at.y - cam.scrollY * (1 - scroll.y);
      const parts = (go as { list?: unknown }).list;
      if (Array.isArray(parts)) {
        for (const part of [...partsOf(go)].reverse()) walk(part, own, scroll);
        if (own && partsDrawnAt(go, wx, wy)) out.push(own);
      } else if (own && drawnAt(go, wx, wy)) out.push(own);
    };
    for (const go of [...scene.children.list].reverse()) walk(go);
  }
  return out;
}

/**
 * Every target under a canvas point, front to back: visible UI leaves (topmost first), then what
 * is seen there in the scenes (a picture's see-through pixels show what is behind it), then what
 * else has the point in its box, the smallest first (the containers of what is seen, too), and UI
 * groups last. Clicking again on the same spot walks down this list.
 */
export function pickAll(
  all: readonly Target[],
  x: number,
  y: number,
  /** The file being edited: clicks inside an actor instance select the instance, not its parts. */
  editFile?: string,
): Target[] {
  const isUi = (t: Target): t is UiTarget => t.kind === "ui";
  const ui = all.filter(isUi).filter((t) => inside(t.rect, x, y));
  ui.reverse();
  const made = all.filter((t): t is WorldTarget | CodeTarget => !isUi(t));
  const own = made.filter((t) => t.kind === "world" && t.source.file === editFile);
  const inScene = own.length > 0 ? own : made;
  const size = ({ rect }: Target) => rect.w * rect.h;
  const depth = (t: Target) => (t.kind === "world" ? t.depth : t.kind === "code" ? t.order : 0);
  const boxes = inScene
    .filter((t) => inside(t.rect, x, y))
    .sort((a, b) => size(a) - size(b) || depth(b) - depth(a));
  // An empty UI group (a full-screen HUD root) comes last: the world wins.
  return [
    ...new Set([
      ...ui.filter((t) => !t.group),
      ...seenAt(inScene, x, y),
      ...boxes,
      ...ui.filter((t) => t.group),
    ]),
  ];
}

/** The frontmost target under a canvas point (see `pickAll`). */
export function pick(
  all: readonly Target[],
  x: number,
  y: number,
  editFile?: string,
): Target | undefined {
  return pickAll(all, x, y, editFile)[0];
}
