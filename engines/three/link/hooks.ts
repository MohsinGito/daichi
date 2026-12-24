/** Where things are in a running Three.js game: Daichi's contract (`@daichi/kit`, `hooks.ts`). */
import type { Hooks } from "@daichi/kit";
import type { DaichiPage } from "@daichi/kit/page";
import type { Rect } from "@daichi/runtime/content/layout";
import type { DomLayout } from "@daichi/runtime/dom/ui";
import { MathUtils, Object3D, type PerspectiveCamera } from "three";
import type { At } from "../loader/feel";
import type { Drawing } from "./drawing";
import { readProps } from "./props";
import type { Stage } from "./stage";
import { find, Picture } from "./things";

/** The element of a screen's part. */
const partOf = (trail: string) => `[data-daichi-node="${CSS.escape(trail)}"]`;

/** A screen covers its layer, however large its design is. */
function sizeOf({ el, scale }: DomLayout): { w: number; h: number } {
  const layer = el.parentElement;
  return { w: (layer?.clientWidth ?? 0) / scale, h: (layer?.clientHeight ?? 0) / scale };
}

/** `screens`: the ones that are open. `stage`: Daichi's own, when the page shows one file alone. */
export function hooks(
  page: DaichiPage,
  now: () => Drawing,
  screens: () => DomLayout[],
  stage?: Stage,
): Hooks {
  const picture = () => {
    const { scene, camera, renderer } = now();
    return new Picture(scene, camera, renderer.domElement);
  };

  return {
    canvas: () => now().renderer.domElement,
    // Read each time: a game may add an effect over its picture, or take it away.
    get draw() {
      return now().again;
    },

    game: {
      get renderer() {
        return now().renderer;
      },
      get scene() {
        return now().scene;
      },
      get camera() {
        return now().camera;
      },
      /** What the game's own code put there for Daichi's Scenarios and Actions. */
      get game() {
        return (globalThis as { game?: unknown }).game;
      },
    },
    point(thing) {
      const r = thing instanceof Object3D ? picture().rect(thing) : undefined;
      return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    },
    seed(n) {
      MathUtils.seededRandom(n);
    },

    tree: () => find(now().scene).map((f) => f.thing),
    rects(only) {
      const seen = picture();
      const out: Record<string, Rect> = {};
      for (const { object, thing } of find(now().scene)) {
        const rect = !only || only.includes(thing.id) ? seen.rect(object) : undefined;
        if (rect) out[thing.id] = rect;
      }
      return out;
    },
    pick: (x, y) => picture().pick(x, y, stage?.file),
    props(id) {
      const object = find(now().scene).find((f) => f.thing.id === id)?.object;
      return object && readProps(object);
    },
    numbers() {
      const { renderer, camera } = now();
      const { name, position, zoom = 1 } = camera as PerspectiveCamera;
      const { x, y, z } = position;
      const draws = renderer.info?.render.calls;
      return {
        cameras: [{ name: name || "camera", x, y, z, zoom }],
        ...(draws !== undefined && { draws }),
      };
    },

    content: {
      screens: () =>
        screens().map((s) => ({
          id: s.id,
          size: sizeOf(s),
          parts: () => s.laidOut(),
          rect(trail) {
            const r = s.laidOut().find((n) => n.trail === trail)?.rect;
            return r && { x: r.x * s.scale, y: r.y * s.scale, w: r.w * s.scale, h: r.h * s.scale };
          },
          show: (data) => void s.replace(data),
        })),
      place(at) {
        if (!at) return {};
        if (!("node" in at)) return { at: picture().worldAt(at.x, at.y) };
        const [, screen, trail] = /^ui:([^/]+)\/(.*)$/.exec(at.node) ?? [];
        if (screen !== undefined && trail !== undefined)
          return {
            at: screens()
              .find((s) => s.id === screen)
              ?.el.querySelector(partOf(trail)),
          };
        return { at: find(now().scene).find((f) => f.thing.id === at.node)?.object };
      },
      play: ({ id, at }) => stage?.feel(id, at as At | undefined),
    },

    // The parts of a screen are elements over the canvas, which Three's handles don't reach.
    ...(stage?.screen === undefined && {
      // A chunk of its own: only Scene view loads it.
      async editor(host) {
        const { ThreeEditor } = await import("../editor");
        return new ThreeEditor(host, page, now(), stage);
      },
    }),
  };
}
