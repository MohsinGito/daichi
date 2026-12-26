/** How to look into a running Babylon.js game: Daichi's contract (`@daichi/kit`, `hooks.ts`). */
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import type { Hooks } from "@daichi/kit";
import { drawAgain, now } from "./drawing";
import { Picture } from "./picture";
import { type Item, isShown, itemsOf, thingOf } from "./things";
import { fieldsOf, setField } from "./values";

type Rects = Awaited<ReturnType<NonNullable<Hooks["rects"]>>>;

const scenes = () => now()?.scenes ?? [];
const items = () => scenes().flatMap(itemsOf);
const item = (id: string) => items().find((item) => item.id === id);

/** Files on their way, shaders that aren't built, an animation with an end. */
const isBusy = (scene: Scene) =>
  scene.getWaitingItemsCount() > 0 ||
  (scenes().includes(scene) &&
    (!scene.isReady() ||
      scene.animatables?.some((a) => a.animationStarted && !a.loopAnimation && !a.paused)));

const rectOf = (item: Item) => new Picture(item.scene).rect(item);

/** The id of what is in front there. */
function pick(x: number, y: number): string | undefined {
  for (const scene of scenes().reverse()) {
    const id = new Picture(scene).pick(x, y);
    if (id) return id;
  }
  return undefined;
}

export const hooks: Hooks = {
  canvas: () => now()?.engine.getRenderingCanvas() ?? undefined,
  draw() {
    const drawing = now();
    if (drawing) drawAgain(drawing);
  },
  capture: {
    hide({ ui }) {
      const shown = ui
        ? items().flatMap((i) => (i.kind === "ui" && isShown(i) ? [i.it.rootContainer] : []))
        : [];
      for (const root of shown) root.isVisible = false;
      return () => {
        for (const root of shown) root.isVisible = true;
      };
    },
  },

  game: {
    get engine() {
      return now()?.engine;
    },
    /** The one in front. */
    get scene() {
      return scenes().at(-1);
    },
    /** All that are drawn, from the back to the front. */
    get scenes() {
      return scenes();
    },
    /** What the game's own code put there for Daichi's Scenarios and Actions. */
    get game() {
      return (globalThis as { game?: unknown }).game;
    },
  },
  busy: () => now()?.engine.scenes.some(isBusy) ?? false,
  point(thing) {
    const found = items().find(({ it }) => it === thing);
    const r = found && rectOf(found);
    return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  },

  tree: () => items().map(thingOf),
  rects(only) {
    const out: Rects = {};
    for (const scene of scenes()) {
      const picture = new Picture(scene);
      for (const item of itemsOf(scene)) {
        const wanted = only ? only.includes(item.id) : true;
        const rect = wanted && isShown(item) ? picture.rect(item) : undefined;
        if (rect) out[item.id] = rect;
      }
    }
    return out;
  },
  pick,
  numbers() {
    const cameras = scenes().flatMap(({ activeCameras, activeCamera }) =>
      activeCameras?.length ? activeCameras : activeCamera ? [activeCamera] : [],
    );
    return {
      cameras: cameras.map(({ name, globalPosition: { x, y, z } }) => ({ name, x, y, z, zoom: 1 })),
      draws: now()?.draws ?? 0,
    };
  },

  props(id) {
    const found = item(id);
    return found && fieldsOf(found);
  },
  set(id, key, value) {
    const found = item(id);
    if (found) setField(found, key, value);
  },
  asset({ kind, path }) {
    const shows = scenes()
      .flatMap((scene) => scene.textures as Texture[])
      .filter((texture) => texture.url?.split("?")[0]?.endsWith(path));
    if (kind !== "image" || shows.length === 0) return location.reload();
    for (const texture of shows)
      texture.updateURL(`${texture.url?.split("?")[0]}?${performance.now()}`);
  },

  // A chunk of its own: only Scene view loads it.
  async editor(host) {
    const { BabylonEditor } = await import("../editor");
    return new BabylonEditor(host, scenes, pick);
  },
};
