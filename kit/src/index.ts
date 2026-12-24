/**
 * `@daichi/kit`: what an engine's link is written with. `hooks.ts` is the contract; read that.
 * This is the page's side: `files.ts` finds the game's files for a page on Vite, `serveFolder.ts`
 * for any other.
 */
import { contentFromFiles } from "@daichi/runtime/content/content";
import { actionFiles, contentFiles, imported, rigFiles, scenarioFiles } from "./files";
import type { Daichi, Engine } from "./hooks";
import { joinGame, reloadWhileHeld } from "./join";
import { type DrawStage, drawIn } from "./stage";

export type * from "./hooks";
export { madeBy, madeHere } from "./sites";
export { noteSoundFiles } from "./soundFiles";
export { watch } from "./watches";

/** Joins this page to Daichi. Call it at once: the game needn't be there yet. */
export function join(engine: Engine): Daichi {
  // The dev server needn't load this page again for a content file (`vite.ts`).
  import.meta.hot?.send("daichi:joined");
  import.meta.hot?.on("vite:beforeFullReload", reloadWhileHeld);
  return joinGame(engine, {
    content: contentFromFiles(contentFiles),
    imported,
    scenarios: scenarioFiles,
    actions: actionFiles,
    side: gameSide(),
  });
}

/** Settles when this game's own side of the link has run, if it has one (the script after the engine's). */
function gameSide(): Promise<unknown> {
  const [, side] = document.querySelectorAll<HTMLScriptElement>("script[data-daichi-folder]");
  // The page says itself what is wrong with it.
  return side ? import(/* @vite-ignore */ side.src).catch(() => {}) : Promise.resolve();
}

/** The page shows one of the game's files alone: draws it over the page, once that has loaded. */
export function drawAlone(daichi: Daichi, draw: DrawStage): void {
  // A WebGL canvas made while the page still parses can fail.
  const start = () => {
    const parent = document.createElement("div");
    parent.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#1b1d24";
    document.body.append(parent);
    drawIn(parent, draw, { daichi, rigs: rigFiles });
  };
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}
