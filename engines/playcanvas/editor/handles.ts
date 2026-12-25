/**
 * PlayCanvas's own gizmos in the game's picture. They listen on the canvas and move the entity
 * itself; here they hear Daichi's surface over it, so nothing of a drag reaches the game.
 */
import type { Space } from "@daichi/kit";
import type { AppBase, Entity, Layer, RotateGizmo, ScaleGizmo, TranslateGizmo } from "playcanvas";
import { libraryOf } from "../link/library";
import { HANDLES, Picture } from "../link/picture";
import { hide } from "../link/things";

export type Part = "move" | "rotate" | "scale";

/** What each kind of handle changes, by axis. */
export const KEYS = {
  move: ["x", "y", "z"],
  rotate: ["rotationX", "rotationY", "rotationZ"],
  scale: ["scaleX", "scaleY", "scaleZ"],
} as const;

/** What of it can be taken hold of, and the axes it changes. */
const SHAPES = { x: "x", y: "y", z: "z", xy: "xy", xz: "xz", yz: "yz", xyz: "xyz", f: "xyz" };

interface Drags {
  /** Runs before each time they are drawn. */
  before(): void;
  start(): void;
  end(): void;
}

// Its fields are written out: a game that isn't on Vite gets this file with only its types taken off.
export class Handles {
  private readonly app: AppBase;
  private readonly surface: HTMLElement;
  private readonly layer: Layer;
  private readonly gizmos:
    | { move: TranslateGizmo; rotate: RotateGizmo; scale: ScaleGizmo }
    | undefined;
  private readonly giveBack: () => void;
  private readonly following;
  /** One of them is held now. */
  held = false;

  constructor(app: AppBase, surface: HTMLElement, { before, start, end }: Drags) {
    this.app = app;
    this.surface = surface;
    const { Color, Gizmo, RotateGizmo, ScaleGizmo, TranslateGizmo } = libraryOf(app) as Required<
      ReturnType<typeof libraryOf>
    >;
    const { canvas } = app.graphicsDevice;
    const camera = new Picture(app).cameras.at(-1);
    // They capture the pointer for as long as one is held.
    this.giveBack = instead(canvas, surface, [
      "setPointerCapture",
      "releasePointerCapture",
      "hasPointerCapture",
    ]);
    this.layer = Gizmo.createLayer(app, HANDLES);
    const known = new Set(app.root.children);
    this.gizmos =
      camera &&
      this.onSurface(() => ({
        move: new TranslateGizmo(camera, this.layer),
        rotate: new RotateGizmo(camera, this.layer),
        scale: new ScaleGizmo(camera, this.layer),
      }));
    for (const node of app.root.children) if (!known.has(node)) hide(node);
    for (const gizmo of Object.values(this.gizmos ?? {})) {
      // As long as a thumb, also on a small picture.
      gizmo.size = 1.7;
      // What can't be written has no handle.
      gizmo.setTheme({ disabled: new Color(0, 0, 0, 0) });
      gizmo.on("transform:start", () => {
        this.held = true;
        start();
      });
      gizmo.on("transform:end", () => {
        // It says so too when it lets go of an entity.
        if (!this.held) return;
        this.held = false;
        end();
      });
    }
    this.following = app.on("prerender", () => {
      if (!this.held) before();
      for (const gizmo of Object.values(this.gizmos ?? {})) gizmo.update();
    });
  }

  close(): void {
    this.following.off();
    this.onSurface(() => {
      for (const gizmo of Object.values(this.gizmos ?? {})) gizmo.destroy();
    });
    this.giveBack();
    this.app.scene?.layers.remove(this.layer);
  }

  as(snap: number, space: Space): void {
    const { move, rotate, scale } = this.gizmos ?? {};
    if (move) move.snapIncrement = snap;
    if (rotate) rotate.snapAngleIncrement = 15;
    if (scale) scale.snapIncrement = 0.1;
    for (const [part, gizmo] of Object.entries(this.gizmos ?? {})) {
      gizmo.snap = snap > 0;
      // A size is always along the entity's own axes.
      gizmo.coordSpace = part === "scale" ? "local" : space;
    }
  }

  /** Shows the handles of one part on an entity, for the values among `can`. */
  show(entity: Entity | undefined, part: Part | undefined, can: readonly string[]): void {
    const camera = entity && new Picture(this.app).cameraOf(entity);
    for (const [name, gizmo] of Object.entries(this.gizmos ?? {})) {
      const keys = KEYS[name as Part];
      const free = "xyz".split("").filter((_, i) => can.includes(keys[i] as string));
      const [on] = gizmo.nodes;
      if (!entity || !camera || name !== part || free.length === 0) {
        if (on) gizmo.detach();
        continue;
      }
      for (const [shape, axes] of Object.entries(SHAPES))
        gizmo.setShapeEnabled(
          shape as Parameters<typeof gizmo.setShapeEnabled>[0],
          axes.split("").every((axis) => free.includes(axis)),
        );
      gizmo.camera = camera;
      if (on !== entity) gizmo.attach(entity);
    }
  }

  /** The power of ten that is about as long as one pixel is where an entity stands. */
  pixel(entity: Entity): number {
    const camera = new Picture(this.app).cameraOf(entity);
    if (!camera) return 0.01;
    const at = entity.getPosition();
    const { x, y, z } = camera.worldToScreen(at);
    const beside = camera.screenToWorld(x + 1, y, at.distance(camera.entity.getPosition()));
    const here = camera.screenToWorld(x, y, at.distance(camera.entity.getPosition()));
    return z > 0 ? 10 ** Math.round(Math.log10(Math.max(beside.distance(here), 1e-6))) : 0.01;
  }

  /** Runs what adds or removes listeners on the canvas, so that they are on the surface. */
  private onSurface<T>(run: () => T): T {
    const back = instead(this.app.graphicsDevice.canvas, this.surface, [
      "addEventListener",
      "removeEventListener",
    ]);
    try {
      return run();
    } finally {
      back();
    }
  }
}

/** Has another element do some of this one's methods, until what it gives is called. */
function instead(it: HTMLElement, other: HTMLElement, names: (keyof HTMLElement)[]): () => void {
  for (const name of names)
    Object.defineProperty(it, name, {
      configurable: true,
      value: (other[name] as () => unknown).bind(other),
    });
  return () => {
    for (const name of names) Reflect.deleteProperty(it, name);
  };
}
