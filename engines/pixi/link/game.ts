/**
 * Finds what draws the game, whichever way it starts. PixiJS 8.2 and newer tells a function in the
 * page of each `Application`, also from inside a build; the others are seen when they draw.
 */
import { noteLines } from "./lines";
import { type Application, canvasOf, type Renderer, type Shown, withPixi } from "./pixi";

/** One PixiJS picture in the page. */
export interface Drawn {
  renderer: Renderer;
  /** A game may draw with a renderer of its own, and its own loop. */
  app?: Application;
}

/** Everything that is in the game. */
export const stageOf = ({ app, renderer }: Drawn): Shown | undefined =>
  app?.stage ?? renderer.lastObjectRendered;

/** A function PixiJS looks for in the page. Another tool may have put one there, or still will. */
function heard(name: string, run: (made: never) => void): void {
  const page = globalThis as Record<string, unknown>;
  let other = page[name];
  const both = (made: never, version: unknown) => {
    if (typeof other === "function") other(made, version);
    run(made);
  };
  Object.defineProperty(page, name, {
    configurable: true,
    get: () => both,
    set(fn) {
      other = fn;
    },
  });
}

/** Calls `run` with what a method of this class is called on, before it runs. */
function called(made: { prototype: object } | undefined, name: string, run: (on: never) => void) {
  let at = made?.prototype as Record<string, unknown> | undefined;
  while (at && !Object.hasOwn(at, name)) at = Object.getPrototypeOf(at);
  const method = at?.[name] as ((...args: unknown[]) => unknown) | undefined;
  if (!at || !method) return;
  at[name] = function (this: never, ...args: unknown[]) {
    run(this);
    return method.apply(this, args);
  };
}

/**
 * Calls `changed` with what draws the game each time that is another one, or none. A game that never
 * had anything on its stage still loads: it isn't there yet.
 */
export function followGame(changed: (now: Drawn | undefined) => void): void {
  let all: Drawn[] = [];
  let last: Drawn | undefined;
  const up = new WeakSet<Drawn>();
  const look = () => {
    for (const one of all) if (stageOf(one)?.children?.length) up.add(one);
    const there = all.filter((one) => up.has(one));
    // The newest one in the page: a game may draw a map or an icon with another, out of sight.
    const now = there.findLast(({ renderer }) => canvasOf(renderer)?.isConnected) ?? there.at(-1);
    if (now !== last) changed(now);
    last = now;
  };
  const add = (made: Drawn) => {
    const { renderer } = made;
    if (all.some((one) => one.renderer === renderer && one.app === made.app)) return;
    all = [...all.filter((one) => one.renderer !== renderer), made];
    // The first that is seen of a PixiJS inside the game's own build.
    const stage = stageOf(made);
    if (stage) noteLines(stage.constructor);
    const gone = () => {
      all = all.filter((one) => one.renderer !== renderer);
      look();
    };
    renderer.runners.destroy?.add({ destroy: gone });
    renderer.runners.postrender?.add({ postrender: look });
  };
  const addApp = (app: Application) => {
    if (app.renderer) add({ app, renderer: app.renderer });
  };

  heard("__PIXI_APP_INIT__", addApp);
  // Older versions tell nobody, and a game with a loop of its own may have no `Application`. All of
  // them draw.
  withPixi((pixi) => {
    called(pixi.Application, "render", addApp);
    called(pixi.WebGLRenderer ?? pixi.Renderer, "render", (renderer: Renderer) => {
      if (!all.some((one) => one.renderer === renderer)) add({ renderer });
    });
  });
}
