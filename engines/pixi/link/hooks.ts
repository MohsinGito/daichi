/** Where things are in a running PixiJS game: Daichi's contract (`@daichi/kit`, `hooks.ts`). */
import type { Hooks } from "@daichi/kit";
import { type Drawn, stageOf } from "./game";
import { canvasOf, type Shown } from "./pixi";
import { readProps, setProp } from "./props";
import { listOf, pick, rectOf, rectsOf, thingOf } from "./things";
import { isMoving } from "./tweens";

export function hooks(drawn: Drawn): Hooks {
  const { app, renderer } = drawn;
  const stage = () => stageOf(drawn);
  const find = (id: string) => {
    const all = stage();
    return all && thingOf(all, id);
  };

  return {
    canvas: () => canvasOf(renderer),
    // A game with a loop of its own may draw in more steps than one: the kit lets it do a frame.
    draw: app && (() => app.stage && app.render()),
    game: {
      app,
      renderer,
      get stage() {
        return stage();
      },
      /** What the game's own code put there for Daichi's Scenarios and Actions. */
      get game() {
        return (globalThis as { game?: unknown }).game;
      },
    },
    busy() {
      const all = stage();
      return !!all && isMoving(all);
    },
    point(thing) {
      const r = rectOf(renderer, thing as Shown);
      return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    },

    tree() {
      const all = stage();
      return all ? listOf(all) : [];
    },
    rects(only) {
      const all = stage();
      return all ? rectsOf(renderer, all, only) : {};
    },
    pick(x, y) {
      const all = stage();
      return all && pick(renderer, all, x, y);
    },
    props(id) {
      const thing = find(id);
      return thing && readProps(thing);
    },
    set(id, key, value) {
      const thing = find(id);
      if (thing) setProp(thing, key, value);
    },
    async editor(host) {
      const { PixiEditor } = await import("../editor");
      return new PixiEditor(host, renderer, find);
    },
    ...(app?.ticker && { numbers: () => ({ timeScale: app.ticker?.speed ?? 1 }) }),
  };
}
