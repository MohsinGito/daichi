/**
 * The game's own PlayCanvas, whichever way it has it: the `playcanvas` package (web components and
 * React bring it too), or the `pc` of a script tag. A package the game doesn't have is an empty
 * module here (`kit/src/vite.ts`).
 */
import type { AppBase } from "playcanvas";
import * as own from "playcanvas";

export type Library = Partial<typeof own>;

/** What the engine tells every app to that it starts, for tools like this one. */
interface ToolsHook {
  register(app: AppBase, about?: unknown): void;
  unregister(app: AppBase): void;
}

const HOOK = Symbol.for("playcanvas.inspector");
const page = globalThis as { pc?: Library; [HOOK]?: ToolsHook };

const libraries = (): Library[] => [own, ...(page.pc ? [page.pc] : [])];

/** The library an app was made with. */
export const libraryOf = (app: AppBase): Library =>
  libraries().find(({ AppBase }) => AppBase && app instanceof AppBase) ?? {};

/** The version the game runs, as far as it is known before its app is there. */
export const version = libraries().find((lib) => lib.version)?.version;

/** Calls `run` with each app the page starts, before anything is in it. */
export function eachApp(run: (app: AppBase) => void): void {
  const before = page[HOOK];
  page[HOOK] = {
    register(app, about) {
      before?.register(app, about);
      run(app);
    },
    unregister: (app) => before?.unregister(app),
  };
  const known = new Set<unknown>();
  const look = ({ AppBase }: Library) => {
    if (!AppBase || known.has(AppBase)) return;
    known.add(AppBase);
    // Before 2.23 the engine tells nobody.
    const { init } = AppBase.prototype;
    AppBase.prototype.init = function (options) {
      init.call(this, options);
      run(this);
    };
    const running = AppBase.getApplication();
    if (running) run(running);
  };
  for (const lib of libraries()) look(lib);
  if (page.pc) return;
  // A script tag that comes after this file makes `pc` first and fills it then: it is whole by the
  // time the game asks for it.
  let late: Library | undefined;
  Object.defineProperty(page, "pc", {
    configurable: true,
    enumerable: true,
    get() {
      if (late) look(late);
      return late;
    },
    set(lib: Library) {
      late = lib;
    },
  });
}
