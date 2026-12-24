/**
 * Daichi's 2D characters (doc 19): pose a rig, play its moves, dress it, and draw it. What makes,
 * checks and renders one is `tools/anim/`.
 */

export { type ApplyOptions, applyClip, eventsBetween, jointsOf, type Mixing } from "./apply";
export type { Atlas, AtlasPage, Region } from "./atlas";
export { imageRegion, originalUV, parseAtlas, regionUV } from "./atlas";
export type {
  BodyDangle,
  BodyFile,
  BodyHitbox,
  BodyJoint,
  BodyMask,
  BodyMesh,
  BodyOutfit,
  BodyPiece,
  BodyPoint,
  BuiltBody,
  DanglePreset,
  DangleSettings,
  JointChange,
  LookFamily,
  Template,
  TemplateHandle,
  TemplateId,
} from "./body";
export {
  allJoints,
  bodyImages,
  buildBody,
  DANGLE_PRESETS,
  dangleJointNames,
  resample,
  TINT_SUFFIX,
} from "./body";
export { bezierAt, keyAt, sample, sample1, stepAt } from "./curve";
export type { DrawCommand, DrawItem, DrawOptions, ResolveRegion } from "./draw";
export { drawBounds, drawList, drawPiece, lookVertices } from "./draw";
export { applyEffect, type Effect, effectOf } from "./effects";
export type { Pt } from "./geom";
export { opaqueBox } from "./geom";
export {
  boxesAt,
  boxesCrossed,
  boxesOverlap,
  type HitBox,
  hitBoxes,
  pointAt,
  polygonContains,
  polygonCrossed,
  polygonsOverlap,
} from "./hit";
export type { CurveChannel, CurveKey, CurveSet, KeyKind } from "./keys";
export {
  atFrame,
  CURVE_CHANNELS,
  colorHex,
  countKeys,
  hexColor,
  inSlope,
  keyValue,
  kindOf,
  outSlope,
  slopesOf,
  sortKeys,
  withKind,
} from "./keys";
export * from "./model";
export type { PlayerEvent, PlayOptions } from "./player";
export { DEFAULT_MIX, RigPlayer } from "./player";
export type { DangleMode } from "./pose";
export { Rig, wrapDeg } from "./pose";
export type { Bitmap, RasterOptions } from "./raster";
export { blank, line, paste, rasterize, straight } from "./raster";
export { compileRule, type LookRule, MIN_HOLD, ruleLooks, steady } from "./rules";
export type { ShippedKeys, ShippedMove, ShippedRig } from "./shipped";
export { ATLAS_PAGE, loadShippedRig, RIG_FORMAT, reduceKeys, shipClip, shipRig } from "./shipped";
export type { RenderOptions, View } from "./webgl";
export { RigRenderer } from "./webgl";
