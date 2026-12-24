/**
 * `@daichi/kit`: what an engine's link is written with. `hooks.ts` is the contract; read that.
 * This is for a page on Vite, which finds the game's files.
 */
import { actionFiles, content, scenarioFiles } from "./files";
import type { Daichi, Engine } from "./hooks";
import { joinGame, reloadWhileHeld } from "./join";

export { drawAlone } from "./files";
export type * from "./hooks";

/** Joins this page to Daichi. Call it at once: the game needn't be there yet. */
export function join(engine: Engine): Daichi {
  // The dev server needn't load this page again for a content file (`vite.ts`).
  import.meta.hot?.send("daichi:joined");
  import.meta.hot?.on("vite:beforeFullReload", reloadWhileHeld);
  return joinGame(engine, { content, scenarios: scenarioFiles, actions: actionFiles });
}
