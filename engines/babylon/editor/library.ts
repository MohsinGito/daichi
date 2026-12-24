/** What the handles are made of, from the game's own Babylon.js. Only Scene view loads these. */

import * as position from "@babylonjs/core/Gizmos/positionGizmo";
import * as rotation from "@babylonjs/core/Gizmos/rotationGizmo";
import * as scale from "@babylonjs/core/Gizmos/scaleGizmo";
import * as vector from "@babylonjs/core/Maths/math.vector";
import * as nodes from "@babylonjs/core/Meshes/transformNode";
import * as layer from "@babylonjs/core/Rendering/utilityLayerRenderer";
import type { Scene } from "@babylonjs/core/scene";
import { libraryOf } from "../link/library";

const parts = { ...position, ...rotation, ...scale, ...vector, ...nodes, ...layer };
export type Parts = typeof parts;

/** The old package and the script tag have everything in one. */
export function partsOf(scene: Scene): Parts {
  const whole = libraryOf(scene) as Partial<Parts>;
  return whole.PositionGizmo ? (whole as Parts) : parts;
}
