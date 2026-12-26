/**
 * The game's own Babylon.js, whichever way it has it: the `@babylonjs/core` package, the older
 * `babylonjs`, or the `BABYLON` of a script tag. A package the game doesn't have is an empty module
 * here (`kit/src/vite.ts`).
 *
 * Only files that change nothing in the library are imported. Many others add a feature by being
 * imported: the game would work in Daichi and miss it in its release.
 */
import * as rays from "@babylonjs/core/Culling/ray.core";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import * as abstract from "@babylonjs/core/Engines/abstractEngine";
import * as store from "@babylonjs/core/Engines/engineStore";
import * as thin from "@babylonjs/core/Engines/thinEngine";
import type { Scene } from "@babylonjs/core/scene";
// @ts-expect-error Daichi itself doesn't have this package.
import * as whole from "babylonjs";

/** What the link needs of a library. Older releases don't have all of it. */
export type Library = Partial<typeof rays & typeof store & typeof abstract & typeof thin>;

const page = globalThis as { BABYLON?: Library };

/** Babylon.js as it was imported; empty when the page has it from a script tag. */
const imported: Library[] = [{ ...rays, ...store, ...abstract, ...thin }, whole.default ?? whole];

/** Which library made an engine. */
const madeBy = new WeakMap<AbstractEngine, Library>();
export const libraryOf = (scene: Scene): Library => madeBy.get(scene.getEngine()) ?? {};

/** The version the game runs, as far as it is known before its engine is there. */
export const version = [...imported, page.BABYLON ?? {}]
  .map((lib) => (lib.AbstractEngine ?? lib.ThinEngine)?.Version)
  .find(Boolean);

/** Calls `run` with each thing in a list, now and whenever one is put in it. */
export function eachIn<T>(list: T[], run: (item: T) => void): void {
  for (const item of list) run(item);
  const { push } = list;
  Object.defineProperty(list, "push", {
    configurable: true,
    value(...items: T[]) {
      for (const item of items) run(item);
      return push.apply(this, items);
    },
  });
}

/** Calls `run` with each engine the page makes, whatever its kind, before it has a scene. */
export function eachEngine(run: (engine: AbstractEngine) => void): void {
  const known = new Set<unknown>();
  const look = (lib: Library | undefined) => {
    if (!lib?.EngineStore || known.has(lib.EngineStore)) return;
    known.add(lib.EngineStore);
    eachIn(lib.EngineStore.Instances, (engine) => {
      madeBy.set(engine, lib);
      run(engine);
    });
  };
  for (const lib of imported) look(lib);
  look(page.BABYLON);
  if (page.BABYLON) return;
  // Its script tag may come after this file.
  let late: Library | undefined;
  Object.defineProperty(page, "BABYLON", {
    configurable: true,
    enumerable: true,
    get: () => late,
    set(lib: Library) {
      late = lib;
      look(lib);
    },
  });
}
