/**
 * Babylon's own gizmos in one scene: arrows, rings and boxes in a layer of their own over it. They
 * are never on the thing itself: they move a stand-in, and the thing gets the values its code can
 * say. So a mesh the game turns by angles isn't left with a quaternion.
 */
import type { Ray } from "@babylonjs/core/Culling/ray.core";
import type { PointerInfo } from "@babylonjs/core/Events/pointerEvents";
import type { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { UtilityLayerRenderer } from "@babylonjs/core/Rendering/utilityLayerRenderer";
import type { Scene } from "@babylonjs/core/scene";
import type { Space } from "@daichi/kit";
import { cast, see } from "../link/picture";
import type { Item } from "../link/things";
import { fieldsOf } from "../link/values";
import { type Parts, partsOf } from "./library";

export type Part = "move" | "rotate" | "scale";

/** What each kind of handle changes, by axis. */
export const KEYS = {
  move: ["x", "y", "z"],
  rotate: ["rotationX", "rotationY", "rotationZ"],
  scale: ["scaleX", "scaleY", "scaleZ"],
} as const;

/** What Babylon calls a press, a release and a move. */
const EVENTS = { pointerdown: 1, pointerup: 2, pointermove: 4 };
export type PointerKind = keyof typeof EVENTS;

/** How far (px) from where the arrows begin one still takes hold of the thing itself. */
const MIDDLE = 12;

export class Handles {
  readonly scene: Scene;
  /** What the gizmos move, in their own layer. */
  private readonly standIn: TransformNode;
  private readonly lib: Parts;
  private readonly layer: UtilityLayerRenderer;
  private readonly gizmos;

  /** `before` runs before each time they are drawn. */
  constructor(scene: Scene, before: () => void) {
    this.scene = scene;
    this.lib = partsOf(scene);
    const { PositionGizmo, RotationGizmo, ScaleGizmo, TransformNode } = this.lib;
    this.layer = new this.lib.UtilityLayerRenderer(scene, false);
    this.standIn = new TransformNode("daichi", this.layer.utilityLayerScene);
    // Before the gizmos' own: they follow the stand-in in the same picture then.
    this.layer.utilityLayerScene.onBeforeRenderObservable.add(() => {
      this.layer.setRenderCamera(scene.activeCameras?.[0] ?? scene.activeCamera);
      before();
    });
    this.gizmos = {
      move: new PositionGizmo(this.layer, 2),
      rotate: new RotationGizmo(this.layer, 32, false, 2),
      scale: new ScaleGizmo(this.layer, 2),
    };
    // As long as a thumb, also on a small picture.
    for (const gizmo of Object.values(this.gizmos)) gizmo.scaleRatio = 1.5;
  }

  close(): void {
    for (const gizmo of Object.values(this.gizmos)) gizmo.dispose();
    this.layer.dispose();
  }

  as(snap: number, space: Space): void {
    const { move, rotate, scale } = this.gizmos;
    move.snapDistance = snap;
    rotate.snapDistance = snap > 0 ? Math.PI / 12 : 0;
    scale.snapDistance = snap > 0 ? 0.1 : 0;
    // A size is always along the thing's own axes.
    for (const gizmo of [move, rotate])
      gizmo.updateGizmoRotationToMatchAttachedMesh = space === "local";
  }

  /** Shows the handles for the values among `can` that this part changes. */
  show(part: Part | undefined, can: readonly string[]): void {
    for (const [name, gizmo] of Object.entries(this.gizmos)) {
      const [x, y, z] = KEYS[name as Part].map(
        (key, i) =>
          name === part && can.includes(key) && (gizmo.isDragging || !this.endOn(name as Part, i)),
      ) as [boolean, boolean, boolean];
      gizmo.xGizmo.isEnabled = x;
      gizmo.yGizmo.isEnabled = y;
      gizmo.zGizmo.isEnabled = z;
      if ("uniformScaleGizmo" in gizmo) gizmo.uniformScaleGizmo.isEnabled = x && y && z;
      gizmo.attachedNode = x || y || z ? this.standIn : null;
    }
  }

  /** Whether an arrow would point at the camera: a dot in front of the thing, that moves it nowhere. */
  private endOn(part: Part, axis: number): boolean {
    const camera = this.layer.getRenderCamera();
    if (!camera || part === "rotate") return false;
    const { Vector3 } = this.lib;
    const { move } = this.gizmos;
    const { position, rotationQuaternion: turn } = this.standIn;
    const to = position.subtract(camera.globalPosition).normalize();
    const along = new Vector3(...[0, 1, 2].map((i) => Number(i === axis)));
    if (turn && (part === "scale" || move.updateGizmoRotationToMatchAttachedMesh))
      along.applyRotationQuaternionInPlace(turn);
    return Math.abs(Vector3.Dot(to, along)) > 0.95;
  }

  // --- the stand-in and the thing ------------------------------------------------------------------

  place(item: Item): void {
    const { Quaternion, Vector3 } = this.lib;
    const { x = 0, y = 0, z = 0, ...v } = numbersOf(item);
    const { rotationX = 0, rotationY = 0, rotationZ = 0, scaleX = 1, scaleY = 1, scaleZ = 1 } = v;
    const around = this.around(item);
    const { standIn } = this;
    standIn.position = Vector3.TransformCoordinates(new Vector3(x, y, z), around);
    const turn = Quaternion.FromEulerAngles(rotationX, rotationY, rotationZ);
    standIn.rotationQuaternion = this.turnOf(around).multiply(turn);
    standIn.scaling = new Vector3(scaleX, scaleY, scaleZ);
    standIn.computeWorldMatrix(true);
  }

  /** Moves the stand-in by hand: `from` is where it was. */
  moveTo(from: Vector3, by: Vector3): void {
    this.standIn.position = from.add(by);
    this.standIn.computeWorldMatrix(true);
  }

  get position(): Vector3 {
    return this.standIn.position.clone();
  }

  /** The values the thing would have where the stand-in is now. */
  read(item: Item, part: Part): number[] {
    const { Quaternion, Vector3 } = this.lib;
    const { standIn } = this;
    const around = this.around(item);
    if (part === "scale") return standIn.scaling.asArray();
    if (part === "move")
      return Vector3.TransformCoordinates(standIn.position, around.clone().invert()).asArray();
    const turn = standIn.rotationQuaternion ?? Quaternion.FromEulerVector(standIn.rotation);
    return Quaternion.Inverse(this.turnOf(around)).multiply(turn).toEulerAngles().asArray();
  }

  /** What the thing's own place is counted from. */
  private around({ kind, it }: Item): Matrix {
    const parent = kind === "node" ? it.parent : null;
    return parent?.getWorldMatrix() ?? this.lib.Matrix.Identity();
  }

  private turnOf(around: Matrix) {
    const turn = this.lib.Quaternion.Identity();
    around.decompose(undefined, turn);
    return turn;
  }

  // --- the pointer ---------------------------------------------------------------------------------

  /** Tells the gizmos what the pointer does; whether one of them is held now. */
  hear(type: PointerKind, event: PointerEvent, x: number, y: number): boolean {
    const camera = this.layer.getRenderCamera();
    if (!camera) return false;
    const inner = this.layer.utilityLayerScene;
    const { hit, ray } = cast(inner, x, y, camera);
    if (hit) hit.ray = ray;
    const heard = { type: EVENTS[type], event, pickInfo: hit ?? { hit: false, ray } };
    inner.onPointerObservable.notifyObservers(heard as unknown as PointerInfo, EVENTS[type]);
    return Object.values(this.gizmos).some((gizmo) => gizmo.isDragging);
  }

  /** Whether that is where all arrows begin: which of them one would get there is luck. */
  atMiddle(x: number, y: number): boolean {
    const camera = this.layer.getRenderCamera();
    const canvas = this.scene.getEngine().getRenderingCanvas();
    if (!camera || !canvas) return false;
    const at = see(this.standIn.position, camera.getTransformationMatrix());
    const right = ((1 + at.x / at.w) / 2) * canvas.clientWidth;
    const down = ((1 - at.y / at.w) / 2) * canvas.clientHeight;
    return Math.hypot(right - x, down - y) < MIDDLE;
  }

  /**
   * Where a line from the camera meets the flat place through `at` that a thing slides over: the
   * ground, or, for a camera that looks along the ground, the picture itself.
   */
  slide(x: number, y: number, at: Vector3): Vector3 | undefined {
    const camera = this.layer.getRenderCamera();
    if (!camera) return undefined;
    const ray: Ray = cast(this.layer.utilityLayerScene, x, y, camera).ray;
    const { Vector3 } = this.lib;
    const ahead = camera.getDirection(Vector3.Forward(this.scene.useRightHandedSystem));
    const up = Math.abs(ahead.y) > 0.2 ? Vector3.Up() : ahead;
    const far = Vector3.Dot(at.subtract(ray.origin), up);
    const share = far / Vector3.Dot(ray.direction, up);
    return share > 0 && Number.isFinite(share)
      ? ray.origin.add(ray.direction.scale(share))
      : undefined;
  }

  /** The power of ten that is about as long as one pixel is where the thing stands. */
  get pixel(): number {
    const camera = this.layer.getRenderCamera();
    if (!camera) return 0.01;
    const far = this.lib.Vector3.Distance(camera.globalPosition, this.standIn.position);
    return 10 ** Math.floor(Math.log10(Math.max(far, 0.01) / 100));
  }
}

/** Its numbers now, by key. */
export const numbersOf = (item: Item): Record<string, number> =>
  Object.fromEntries(
    fieldsOf(item).flatMap(({ key, value }) => (typeof value === "number" ? [[key, value]] : [])),
  );
