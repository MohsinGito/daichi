/**
 * Scene view's handles in a Three.js game: arrows to move the selected part (rings to turn it,
 * boxes to size it), a box around it, a grid, and on Daichi's stage a camera to look around with.
 * Three's own controls do the work. What is the same in every engine is the kit's (`editing.ts`).
 *
 * A drag moves the object itself; its new place goes into the content file as
 * `<pointer>/transform/pos|rot|scale`, and the part is built from the file again once it ends.
 */
import type { Edit, Editor, EditorHost, Point, Space, Tool } from "@daichi/kit";
import type { DaichiPage } from "@daichi/kit/page";
import type { Json, JsonObject } from "@daichi/runtime/content/json";
import { obj } from "@daichi/runtime/content/json";
import { getPointer, type PatchOp } from "@daichi/runtime/content/patch";
import { BoxHelper, GridHelper, MathUtils, Object3D } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { Drawing } from "../link/drawing";
import { frame, type Stage } from "../link/stage";
import { find, ownOf, Picture } from "../link/things";
import { data } from "../loader/world";

/** Pixels for each unit of the world: Daichi's grid is in pixels, as pictures and moments are. */
const UNIT = 100;
const ROTATION_SNAP = MathUtils.degToRad(15);
/** The floor of Daichi's stage, a line for each unit. */
const GRID_LINES = 40;

type Part = "pos" | "rot" | "scale";

/** What each tool changes. A rect in 3D is a size on the object's own plane. */
const PARTS: Record<Exclude<Tool, "hand">, Part> = {
  move: "pos",
  rotate: "rot",
  scale: "scale",
  rect: "scale",
};
const MODES = { pos: "translate", rot: "rotate", scale: "scale" } as const;

function round(v: number, digits: number): number {
  const k = 10 ** digits;
  return Math.round(v * k) / k || 0;
}

/** What writes `o`'s placement into its file (only the part the tool changes). */
export function transformOps(
  o: Object3D,
  pointer: string,
  node: JsonObject | undefined,
  part: Part,
): PatchOp[] {
  const ops: PatchOp[] = [];
  if (!obj(node?.transform)) ops.push({ op: "add", path: `${pointer}/transform`, value: {} });
  let value: Json;
  if (part === "pos") value = o.position.toArray().map((v) => round(v, 3));
  else if (part === "rot")
    value = [o.rotation.x, o.rotation.y, o.rotation.z].map((r) => round(MathUtils.radToDeg(r), 2));
  else {
    const s = o.scale.toArray().map((v) => round(v, 3));
    value = s[0] === s[1] && s[1] === s[2] ? (s[0] ?? 1) : s;
  }
  ops.push({ op: "add", path: `${pointer}/transform/${part}`, value });
  return ops;
}

/** What the editor draws, in the game's own scene. `before` runs before each time it is drawn. */
class Handles extends Object3D {
  constructor(private readonly before: () => void) {
    super();
    ownOf(this);
  }

  override updateMatrixWorld(force?: boolean): void {
    this.before();
    super.updateMatrixWorld(force);
  }
}

export class ThreeEditor implements Editor {
  private readonly handles = new Handles(() => this.follow());
  private readonly gizmo: TransformControls;
  private readonly orbit: OrbitControls | undefined;
  private readonly box = new BoxHelper(new Object3D(), 0x8b7cf6);
  private readonly lines = new GridHelper(GRID_LINES, GRID_LINES, 0x555a66, 0x30333c);
  private part: Part | undefined = "pos";
  private flat = false;
  private space: Space = "world";
  private id: string | null = null;
  private selected: Object3D | undefined;
  private edit: Edit | undefined;

  constructor(
    private readonly host: EditorHost,
    private readonly page: DaichiPage,
    private readonly drawing: Drawing,
    private readonly stage: Stage | undefined,
  ) {
    const { scene, camera } = drawing;
    const surface = host.surface();
    if (stage) {
      this.orbit = new OrbitControls(camera, surface);
      this.orbit.target = stage.target;
      this.orbit.update();
      this.orbit.addEventListener("change", () => host.look());
      this.handles.add(this.lines);
    }
    this.gizmo = new TransformControls(camera, surface);
    this.gizmo.addEventListener("change", () => host.look());
    this.gizmo.addEventListener("dragging-changed", ({ value }) => this.dragging(value === true));
    this.gizmo.addEventListener("objectChange", () => this.moved());
    // A press on a handle is no click on what is behind it.
    surface.addEventListener("pointerdown", this.pressed);
    this.handles.add(this.gizmo.getHelper(), this.box);
    scene.add(this.handles);
    this.refresh();
  }

  select(id: string | null): void {
    this.id = id;
    this.selected = this.object(id);
    this.refresh();
  }

  tool(tool: Tool, { snap, space }: { snap?: number; space: Space }): void {
    this.part = tool === "hand" ? undefined : PARTS[tool];
    this.flat = tool === "rect";
    this.space = space;
    if (snap !== undefined) {
      this.gizmo.setTranslationSnap(snap > 0 ? snap / UNIT : null);
      this.gizmo.setRotationSnap(snap > 0 ? ROTATION_SNAP : null);
      this.gizmo.setScaleSnap(snap > 0 ? 0.1 : null);
    }
    this.refresh();
  }

  grid(show: boolean): void {
    this.lines.visible = show;
  }

  focus(id: string): void {
    const object = this.object(id);
    const middle = object && frame(this.drawing.camera, object);
    if (!middle || !this.orbit) return;
    this.orbit.target.copy(middle);
    this.orbit.update();
  }

  /** Adds an actor to the file that Daichi's stage shows. */
  drop(actor: string, to: Point): void {
    const { file, root } = this.stage ?? {};
    const parent = file && obj(getPointer(this.page.fileJson(file), "/root"));
    if (!file || !root || !parent) return;
    const { renderer, scene, camera } = this.drawing;
    const place = new Picture(scene, camera, renderer.domElement).worldAt(to.x, to.y);
    root.worldToLocal(place);
    const { children } = parent;
    const count = Array.isArray(children) ? children.length : 0;
    const ops: PatchOp[] = Array.isArray(children)
      ? []
      : [{ op: "add", path: "/root/children", value: [] }];
    const name = actor.split("/").at(-1) ?? actor;
    const pos = place.toArray().map((v) => round(v, 3));
    ops.push({ op: "add", path: "/root/children/-", value: { name, actor, transform: { pos } } });
    const edit = this.host.edit(file);
    edit.change(ops);
    edit.end();
    const id = `${file}#/root/children/${count}`;
    this.select(id);
    this.host.select(id);
  }

  close(): void {
    this.host.surface().removeEventListener("pointerdown", this.pressed);
    this.orbit?.dispose();
    this.gizmo.dispose();
    this.handles.removeFromParent();
  }

  private object(id: string | null): Object3D | undefined {
    return find(this.drawing.scene).find((f) => f.thing.id === id)?.object;
  }

  /** The handles on what is selected. What code made has no file to write its place into. */
  private refresh(): void {
    const { selected, gizmo, part } = this;
    this.box.visible = selected !== undefined;
    if (!selected || !part || !data(selected).daichiOrigin) {
      gizmo.detach();
      return;
    }
    gizmo.setMode(MODES[part]);
    // A size is always on the object's own axes.
    gizmo.setSpace(part === "scale" ? "local" : this.space);
    gizmo.showZ = !this.flat;
    gizmo.attach(selected);
  }

  /** An edit builds a part again, so the selected one may be another object by now. */
  private follow(): void {
    if (this.selected && !isIn(this.selected, this.drawing.scene)) {
      this.selected = this.object(this.id);
      this.refresh();
    }
    if (this.selected) this.box.setFromObject(this.selected);
  }

  private readonly pressed = (e: PointerEvent): void => {
    if (this.gizmo.axis) e.preventDefault();
  };

  private dragging(on: boolean): void {
    if (this.orbit) this.orbit.enabled = !on;
    const origin = this.selected && data(this.selected).daichiOrigin;
    if (on && origin) this.edit = this.host.edit(origin.file);
    else if (!on) {
      this.edit?.end();
      this.edit = undefined;
    }
  }

  private moved(): void {
    const { selected, part } = this;
    const origin = selected && data(selected).daichiOrigin;
    if (!origin || !part) return;
    const node = obj(getPointer(this.page.fileJson(origin.file), origin.pointer));
    this.edit?.change(transformOps(selected, origin.pointer, node, part), "shown");
  }
}

function isIn(object: Object3D, scene: Object3D): boolean {
  let top = object;
  while (top.parent) top = top.parent;
  return top === scene;
}
