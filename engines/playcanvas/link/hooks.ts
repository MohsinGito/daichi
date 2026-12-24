/** How to look into a running PlayCanvas game: Daichi's contract (`@daichi/kit`, `hooks.ts`). */
import type { Hooks } from "@daichi/kit";
import type { AppBase, Asset, Entity, Texture } from "playcanvas";
import { now } from "./apps";
import { libraryOf } from "./library";
import { Picture, type Rect, UI_LAYER } from "./picture";
import { byId, entitiesOf, isEntity, thingsOf } from "./things";
import { fieldsOf, setField } from "./values";

const find = (id: string): Entity | undefined => {
  const app = now();
  return app && byId(app).get(id);
};

/** What an animation of one entity still has to do. */
function isMoving({ anim, sprite, particlesystem }: Entity): boolean {
  if (anim?.playing && anim.layers.some((layer) => layer.transitioning)) return true;
  const clip = sprite?.currentClip;
  if (clip?.isPlaying && !clip.loop) return true;
  return particlesystem?.loop === false && particlesystem.isPlaying();
}

function isBusy(app: AppBase): boolean {
  if (app.assets.list().some((asset) => asset.loading)) return true;
  return app.timeScale > 0 && entitiesOf(app).some((entity) => entity.enabled && isMoving(entity));
}

export const hooks: Hooks = {
  canvas: () => now()?.graphicsDevice.canvas,
  draw: () => now()?.render(),
  capture: {
    hide({ ui }) {
      const layer = ui ? now()?.scene.layers.getLayerById(UI_LAYER) : undefined;
      const shown = layer?.enabled;
      if (layer) layer.enabled = false;
      return () => {
        if (layer && shown) layer.enabled = true;
      };
    },
  },

  game: {
    get app() {
      return now();
    },
    get root() {
      return now()?.root;
    },
    /** What the game's own code put there for Daichi's Scenarios and Actions. */
    get game() {
      return (globalThis as { game?: unknown }).game;
    },
  },
  busy: () => {
    const app = now();
    return app ? isBusy(app) : false;
  },
  point(thing) {
    const app = now();
    if (!app || !(thing as Entity | null)?.root || !isEntity(thing as Entity)) return undefined;
    const picture = new Picture(app);
    const entity = thing as Entity;
    const r = picture.rect(entity);
    return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : picture.point(entity.getPosition());
  },

  tree: () => {
    const app = now();
    return app ? thingsOf(app) : [];
  },
  rects(only) {
    const app = now();
    if (!app) return {};
    const picture = new Picture(app);
    const rects: Record<string, Rect> = {};
    for (const [id, entity] of byId(app)) {
      const rect =
        entity.enabled && (only?.includes(id) ?? true) ? picture.rect(entity) : undefined;
      if (rect) rects[id] = rect;
    }
    return rects;
  },
  async pick(x, y) {
    const app = now();
    if (!app) return undefined;
    byId(app);
    return new Picture(app).pick(x, y);
  },
  numbers() {
    const app = now();
    if (!app) return {};
    return {
      cameras: new Picture(app).cameras.map(({ entity }) => {
        const { x, y, z } = entity.getPosition();
        return { name: entity.name, x, y, z, zoom: 1 };
      }),
      timeScale: app.timeScale,
      draws: app.stats.drawCalls.total,
    };
  },

  props(id) {
    const entity = find(id);
    return entity && fieldsOf(entity);
  },
  set(id, key, value) {
    const entity = find(id);
    if (entity) setField(entity, key, value);
  },
  async asset({ kind, path }) {
    const urlOf = ({ file }: Asset) => (file as { url?: string } | null)?.url?.split("?")[0] ?? "";
    const assets = now()?.assets.list() ?? [];
    const pictures = assets.filter(
      (asset) => asset.type === "texture" && urlOf(asset).endsWith(path),
    );
    if (kind !== "image" || pictures.length === 0) return location.reload();
    for (const asset of pictures) {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.src = `${urlOf(asset)}?${performance.now()}`;
      await image.decode();
      // The texture stays: whatever is painted with it shows the new picture. Without the first line
      // one of another size doesn't come through.
      const texture = asset.resource as Texture | undefined;
      texture?.resize(image.width, image.height);
      texture?.setSource(image);
    }
  },

  // A chunk of its own: only Scene view loads it.
  async editor(host) {
    const app = now();
    // Older releases have no handles of their own, or ones that can't leave out an axis.
    if (!app || !libraryOf(app).TranslateGizmo?.prototype.setTheme) return undefined;
    const { PlayCanvasEditor } = await import("../editor");
    return new PlayCanvasEditor(host, app);
  },
};
