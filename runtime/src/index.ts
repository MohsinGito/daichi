/**
 * `@daichi/runtime`: what Daichi's app uses of the engine-free core. The rest of this package is
 * the content loader Daichi copies into a game (`src/loader.*.ts` and the parts beside them), the
 * dev link (`src/link/`), and the tools `scripts/build-lint.ts` bundles.
 */

export {
  applyToActorOps,
  isOverridden,
  nodeValue,
  resolveValue,
  revertOps,
  setOverrideOps,
} from "./core/actorOverrides";
export { classify, contentFromFiles, kitFontFiles } from "./core/content";
export type { Amounts } from "./core/economy";
export { Economy, parseCsv } from "./core/economy";
export type { FeelKnobs, NumberStyle } from "./core/feelProfile";
export { readKnobs } from "./core/feelProfile";
export type { Json, JsonObject } from "./core/json";
export type { LaidNode, Rect } from "./core/layout";
export { ANCHOR_PRESETS, anchorOf, computeLayout, uiScale } from "./core/layout";
export type { CodeProps, DaichiMessage, LintIssue, TreeNode } from "./core/link";
export { readMode } from "./core/link";
export { fontStack } from "./core/measure";
export type { PatchOp } from "./core/patch";
export { getPointer, pointerSegment } from "./core/patch";
export type { PropDef } from "./core/props";
export { typeDef } from "./core/props";
export { expandStates } from "./core/states";
export type { Take } from "./core/take";
