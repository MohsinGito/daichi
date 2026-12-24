/** Where things are in a running Phaser game: Daichi's contract (`@daichi/kit`, `hooks.ts`). */
import type { Hooks } from "@daichi/kit";
import type { Rect } from "@daichi/runtime/content/layout";
import Phaser from "phaser";
import type { At } from "../loader/feel";
import { busy, camera, debugDrawing, followed, middle } from "./look";
import { codeObject, editedFile, pick, shownScenes, targets, things } from "./pick";
import type { DaichiGame } from "./plugin";
import { applyProps, readProps } from "./props";
import { reloadAsset } from "./reloadAssets";
import { tree } from "./tree";

export function hooks(g: DaichiGame): Hooks {
  const game = g.phaserGame;
  const running = () => game.scene.getScenes(true);
  /** CSS pixels for each pixel of the game: a 720 wide game on a 375 wide phone is scaled. */
  const css = () => (game.canvas.clientWidth || game.scale.width) / game.scale.width;
  const toCss = ({ x, y, w, h }: Rect): Rect => {
    const k = css();
    return { x: x * k, y: y * k, w: w * k, h: h * k };
  };
  const screens = () => shownScenes(g).flatMap((s) => s.screens());

  return {
    canvas: () => game.canvas,
    draw() {
      const { renderer, events, loop } = game;
      renderer.preRender();
      events.emit(Phaser.Core.Events.PRE_RENDER, renderer, loop.time, 0);
      game.scene.render(renderer);
      renderer.postRender();
      events.emit(Phaser.Core.Events.POST_RENDER, renderer, loop.time, 0);
    },
    capture: {
      hide({ debug, ui }) {
        const hidden = [
          ...(debug ? running().flatMap(debugDrawing) : []),
          ...(ui ? screens().map((h) => h.root) : []),
        ].filter((o) => o.visible);
        for (const o of hidden) o.setVisible(false);
        return () => {
          for (const o of hidden) o.setVisible(true);
        };
      },
      focus: () => followed(running()[0]?.cameras.main),
    },

    game,
    busy: () => running().some(busy),
    point(thing) {
      const at = middle(thing);
      const k = css();
      return at && { x: at.x * k, y: at.y * k };
    },
    seed: (n) => Phaser.Math.RND.sow([String(n)]),

    tree: () => tree(g),
    rects: (only) => Object.fromEntries(things(g, only).map((t) => [t.id, toCss(t.rect)])),
    pick(x, y) {
      const k = css();
      return pick(things(g), x / k, y / k, editedFile(g))?.id;
    },
    scene: () => (g.page.alone ? g.page.mode.scene : running()[0]?.sys.settings.key),
    numbers: () => ({
      cameras: running().map(camera),
      timeScale: Math.min(1, ...running().map((s) => s.time.timeScale)),
    }),

    props(id) {
      const made = codeObject(g, id);
      if (!made) return undefined;
      const values = readProps(made.type, made as never);
      return Object.entries(values).map(([key, value]) => ({ key, value }));
    },
    set(id, key, value) {
      const made = codeObject(g, id);
      if (made) applyProps(made.type, made as never, { [key]: value });
    },
    asset: (file) => reloadAsset(g, file),

    content: {
      screens: () =>
        screens().map((h) => ({
          id: h.id,
          size: h.screen,
          parts: () => h.laidOut(),
          rect(trail) {
            const r = h.screenRect(trail);
            return r && toCss(r);
          },
          show: (data) => h.replace(data),
        })),
      place(at) {
        const scene = g.activeScene();
        if (!at) return { scene };
        const k = css();
        if (!("node" in at)) return { scene, at: { x: at.x / k, y: at.y / k } };
        const t = targets(g).find((target) => target.id === at.node);
        if (!t) return { scene };
        if (t.kind === "world") return { scene, at: t.holder };
        return { scene, at: { x: t.rect.x + t.rect.w / 2, y: t.rect.y + t.rect.h / 2 } };
      },
      play: ({ id, at, scene }) => g.sceneOf(scene as Phaser.Scene)?.feel(id, at as At),
    },

    // A chunk of its own: only Scene view loads it.
    async editor(host) {
      const { PhaserEditor } = await import("../editor");
      return new PhaserEditor(g, host);
    },
  };
}
