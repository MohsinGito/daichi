/**
 * What the dev link does the same way in every engine: it finds the Scenario
 * files in `.daichi/scenarios/` and the game's content files, passes on a content file saved
 * on disk, and hands every change to the game's own content loader.
 */

import "./parts";
import { contentFromFiles } from "@daichi/runtime/content/content";
import { BUILT_EVENT, type Built, type BuiltLayer, FILE_EVENT } from "@daichi/runtime/content/dev";
import type { Json } from "@daichi/runtime/content/json";
import type { ContentStore } from "@daichi/runtime/content/store";
import type { ActionModule } from "./actions";
import type { ScenarioModule } from "./scenarios";
import { happened, played } from "./take";
import { trace } from "./trace";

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
export const rigFiles = import.meta.glob(
  ["/**/*.rig.json", "!**/node_modules/**", "!**/dist/**", "!**/public/**", "!**/.daichi/**"],
  { import: "default" },
);

// What the game's own loader and sound part say they play; the engine's hooks can't see it.
window.addEventListener(BUILT_EVENT, (e) => {
  const { kind, id, object } = (e as CustomEvent<Built>).detail;
  if (kind === "sound") happened.note(`sound:${id}`);
  else if (kind === "feel") {
    trace.moment(id);
    played.note("moment", id);
  } else if (kind === "layer") {
    const { label, of } = object as BuiltLayer;
    played.note("layer", id, label, of);
  }
});

// A content file saved on disk (the Vite plugin sends it instead of reloading the page).
const saved = new Set<string>();
import.meta.hot?.on("daichi:reload", (data: { files: Record<string, unknown> }) => {
  for (const file of Object.keys(data.files)) saved.add(file);
  window.dispatchEvent(new CustomEvent("daichi:reload", { detail: data }));
});

const query = new URLSearchParams(location.search);

/** `?daichi=`: what Scene view asked this page to show (`layout`, `actor`, `scene`), if anything. */
export const mode = query.get("daichi");
/** `?scene=`: the scene file Scene view asked for. */
export const sceneId = query.get("scene") ?? "";

/** Whether the page shows one of the game's own screens or actors alone, on Daichi's stage. */
export const alone =
  (mode === "layout" || mode === "actor") &&
  content.paths[`${mode}:${query.get("id") ?? ""}`] !== undefined;

/**
 * The game's own loader and parts follow every change to its files (edit, undo, save). A saved
 * file none of them reads is read by the game's code some other way: the page loads again.
 */
export function forwardFiles(store: ContentStore): void {
  store.onChange((files) => {
    for (const file of files) {
      const json = structuredClone(store.fileJson(file) ?? null);
      const change = new CustomEvent(FILE_EVENT, { detail: { file, json }, cancelable: true });
      const missed = window.dispatchEvent(change);
      if (saved.delete(file) && missed) location.reload();
    }
  });
}

/** Runs `start` once the page has loaded (a WebGL canvas made while it still parses can fail). */
export function whenLoaded(start: () => void): void {
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}

/** A full-page element over the game, for Daichi's own stage. */
export function stageElement(): HTMLDivElement {
  const parent = document.createElement("div");
  parent.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#1b1d24";
  document.body.appendChild(parent);
  return parent;
}
