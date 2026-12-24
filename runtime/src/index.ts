/** `@daichi/runtime`: what Daichi's app uses of it. A game gets the files themselves. */

export {
  applyToActorOps,
  isOverridden,
  nodeValue,
  resolveValue,
  revertOps,
  setOverrideOps,
} from "./content/actorOverrides";
export { classify, contentFromFiles, kitFontFiles } from "./content/content";
export type { FeelKnobs, NumberStyle } from "./content/feelProfile";
export { readKnobs } from "./content/feelProfile";
export type { Json, JsonObject } from "./content/json";
export type { LaidNode, Rect } from "./content/layout";
export { ANCHOR_PRESETS, anchorOf, computeLayout, uiScale } from "./content/layout";
export type { LintIssue } from "./content/lint";
export { fontStack } from "./content/measure";
export type { PatchOp } from "./content/patch";
export { getPointer, pointerSegment } from "./content/patch";
export { expandStates } from "./content/states";
export type { Amounts } from "./parts/economy/economy";
export { Economy, parseCsv } from "./parts/economy/economy";
