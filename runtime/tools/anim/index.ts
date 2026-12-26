/**
 * What makes, checks and renders Daichi's 2D characters (doc 19): reaches (IK), follows, dangles,
 * moves on tracks, outfits, sheets and the Spine JSON importer. The Characters area imports it;
 * Daichi's core runs the same code bundled for Node (`main.ts`).
 */

export type { FitIssue } from "./check";
export { fitIssues, foldShare } from "./check";
export { type ConvertOptions, cleanName, moveKind, RigConverter, thinKeys } from "./convert";
export {
  deleteJoint,
  pieceJoint,
  type Remap,
  type Rigging,
  remapBody,
  renameJoint,
  type SceneLike,
} from "./joints";
export type { MoveMeasure } from "./measure";
export { GAP_LABELS, measureClip, measureMove, movedJoints } from "./measure";
export type {
  BakedMove,
  BakeOptions,
  Beat,
  ColorKey,
  DeformKey,
  Feel,
  LookKey,
  MoveFile,
  MoveKind,
  MoveLayer,
  OrderKey,
  PoseFile,
  PoseRole,
  Spacing,
  TimedPose,
} from "./move";
export {
  anchored,
  bakeMove,
  colorDark,
  colorHeld,
  colorKey,
  ease,
  feelTiming,
  fineValue,
  goalsOf,
  mirrorPose,
  orderChange,
  orderFor,
  ROLES,
  retimePose,
  SPACING_CURVES,
  scaleMove,
  shiftLoop,
  spaced,
  timeOfFrame,
} from "./move";
export type { OutfitIssue, OutfitResult, PartsGuide } from "./outfit";
export { looksUsed, outfitFromParts, outfitIssues, partsGuide } from "./outfit";
export type { Zlib } from "./png";
export { decodePng, encodePng } from "./png";
export { type Profile, type ProfileAction, type ProfileTargets, profileIssues } from "./profile";
export type { Picture, SheetCell, SheetOptions } from "./sheet";
export { contactSheet, framePictures, imageBoxRegion, posePicture } from "./sheet";
export { type SkillRow, type SkillTable, skillMove, skillMoves } from "./skills";
export type { Goal, Goals, Handle, PoseState } from "./solve";
export { GAZE, Poser, scaleGoals } from "./solve";
export { fromSpineJson, isSpine3, parseColor, reorder, supportSkins } from "./spine-json";
export type {
  AnimIssue,
  BakeResult,
  Character,
  CharacterInput,
  LintFacts,
  MoveFacts,
  RenderMode,
  RenderResult,
} from "./tool";
export {
  bakeCharacter,
  characterPartsGuide,
  findMove,
  lintFacts,
  loadCharacter,
  measureReference,
  renderMove,
  renderPose,
} from "./tool";
export {
  type KeypointFrame,
  type KeypointTrack,
  moveFromKeypoints,
  type TrackOptions,
  type TrackResult,
} from "./track";
export type { Brush, PaintMode } from "./weights";
export { brushVertices, meshJoints, paintWeights, weightOf } from "./weights";
export { drawXray, XRAY_COLORS, type XrayLine, type XrayOptions, xrayList } from "./xray";
