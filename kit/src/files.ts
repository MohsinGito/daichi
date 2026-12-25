/**
 * The files Daichi works with in a game on Vite: the Scenarios and Actions in `.daichi/`, and the
 * game's content files. Vite finds them; the paths are from where this file is in a game. For any
 * other page `serveFolder.ts` writes a file with the same exports.
 */
import type { Json } from "@daichi/runtime/content/json";
import type { ActionModule } from "./actions";
import type { ScenarioModule } from "./scenarios";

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
export const contentFiles = import.meta.glob<Json>(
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
);

/**
 * The same files as the game's own code imports them: the very same objects, so what is changed in
 * one the game reads. A page that isn't on Vite has none.
 */
export const imported = contentFiles;

/** Where the game's copy of Daichi's loader is (`/src/content-loader/`), by the file that marks it. */
export const loaderFolders = Object.keys(
  import.meta.glob(["/**/content-loader.json", "!**/node_modules/**", "!**/dist/**"]),
).map((file) => file.slice(0, file.lastIndexOf("/") + 1));

/** The game's rigged characters, for a file shown alone that places one. */
export const rigFiles = import.meta.glob(
  ["/**/*.rig.json", "!**/node_modules/**", "!**/dist/**", "!**/public/**", "!**/.daichi/**"],
  { import: "default" },
);
