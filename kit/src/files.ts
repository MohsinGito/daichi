/**
 * The files Daichi works with in a game on Vite: the Scenarios and Actions in `.daichi/`, and the
 * game's content files. Vite finds them; the paths are from where this file is in a game.
 */
import { contentFromFiles } from "@daichi/runtime/content/content";
import type { Json } from "@daichi/runtime/content/json";
import type { ActionModule } from "./actions";
import type { Daichi } from "./hooks";
import type { ScenarioModule } from "./scenarios";
import { type DrawStage, drawIn } from "./stage";

// Scenarios live in Daichi's folder, never in the game's code: beside `local/kit/`, where this file
// is in a game.
export const scenarioFiles = import.meta.glob<ScenarioModule>(
  "../../../scenarios/**/*.scenario.{ts,tsx,js,mjs}",
);

// Actions too: buttons the user clicks in Play › Actions.
export const actionFiles = import.meta.glob<ActionModule>(
  "../../../actions/**/*.action.{ts,tsx,js,mjs}",
);

// The game's content files, by path from its page's folder (the same files its own loader and parts
// read).
export const content = contentFromFiles({
  ...import.meta.glob<Json>(
    [
      "/**/*.{screen,actor,feel,tuning,scene}.json",
      "/**/theme.json",
      "/**/kit/{colors,texts,fonts,sizes}.json",
      "/**/kit/slices/**/*.slice.json",
      "/**/audio/{events,buses}.json",
      "/**/feel/profile.json",
      "/**/catalog/monetization.json",
      "/**/economy/{currencies,sources,sinks,unlocks,tuning}.json",
      "!**/node_modules/**",
      "!**/dist/**",
      "!**/public/**",
      "!**/.daichi/**",
    ],
    { eager: true, import: "default" },
  ),
});

/** The game's rigged characters, for a file shown alone that places one. */
const rigFiles = import.meta.glob(
  ["/**/*.rig.json", "!**/node_modules/**", "!**/dist/**", "!**/public/**", "!**/.daichi/**"],
  { import: "default" },
);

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
