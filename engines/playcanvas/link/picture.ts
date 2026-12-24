/** Where entities are in the picture, and what is at a point of it. In CSS pixels of the canvas. */
import type { Hooks } from "@daichi/kit";
import { madeBy } from "@daichi/kit";
import type {
  AppBase,
  BoundingBox,
  CameraComponent,
  Entity,
  GraphNode,
  MeshInstance,
  Picker,
  Vec3,
} from "playcanvas";
import { libraryOf } from "./library";
import { entitiesOf, idOf, isEntity } from "./things";

export type Rect = Awaited<ReturnType<NonNullable<Hooks["rects"]>>>[string];
type Point = { x: number; y: number };

/** The layer the engine draws a user interface in. */
export const UI_LAYER = 4;
/** The name of the layer with Scene view's handles. */
export const HANDLES = "Daichi";

const pickers = new WeakMap<AppBase, Picker>();

export class Picture {
  private readonly app: AppBase;
  private readonly width: number;
  private readonly height: number;
  /** From the back to the front. */
  readonly cameras: CameraComponent[];

  constructor(app: AppBase) {
    this.app = app;
    const { canvas } = app.graphicsDevice;
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    this.cameras = entitiesOf(app)
      .flatMap(({ camera, enabled }) =>
        camera?.enabled && enabled && !camera.renderTarget ? [camera] : [],
      )
      .sort((a, b) => a.priority - b.priority);
  }

  /** The box around what one sees of an entity: of its own, else of what is in it. */
  rect(entity: Entity): Rect | undefined {
    const { screen, element } = entity;
    if (screen?.screenSpace) return { x: 0, y: 0, w: this.width, h: this.height };
    if (element?.screen?.screen?.screenSpace) return this.around(element.canvasCorners);
    if (element) return this.seen(element.worldCorners, element.layers);
    const { boxes, layers } = drawnBy(entity);
    if (boxes.length > 0) return this.seen(boxes.flatMap(cornersOf), layers);
    return together(
      entity.children.flatMap((child) => {
        const rect = isEntity(child) && child.enabled ? this.rect(child) : undefined;
        return rect ? [rect] : [];
      }),
    );
  }

  /** Where a point of the world is in the picture; none when it is behind the camera. */
  point(at: Vec3, camera = this.cameras.at(-1)): Point | undefined {
    if (!camera || depth(at, camera) < camera.nearClip) return undefined;
    const { x, y } = camera.worldToScreen(at);
    return { x, y };
  }

  /** The camera one sees an entity through. */
  cameraOf(entity: Entity): CameraComponent | undefined {
    const layers = entity.element?.layers ?? drawnBy(entity).layers;
    return this.seenBy(layers)[0] ?? this.cameras.at(-1);
  }

  /** The id of what is in front there. */
  async pick(x: number, y: number): Promise<string | undefined> {
    const found = this.onScreen(x, y) ?? (await this.inWorld(x, y));
    for (let up: GraphNode | null | undefined = found; up; up = up.parent)
      if (madeBy(up)) return idOf(up as Entity);
    return found && idOf(found);
  }

  // --- the parts of it --------------------------------------------------------------------------

  /** The front part of the user interface there that one sees. */
  onScreen(x: number, y: number): Entity | undefined {
    let front: Entity | undefined;
    for (const entity of entitiesOf(this.app)) {
      const { element, enabled } = entity;
      if (!element?.enabled || !enabled || !element.screen?.screen?.screenSpace) continue;
      if (element.type === "group" || !(element.opacity > 0)) continue;
      if (front?.element && front.element.drawOrder > element.drawOrder) continue;
      if (isIn({ x, y }, element.canvasCorners)) front = entity;
    }
    return front;
  }

  /** The engine draws each thing in a colour of its own, and looks which one is there. */
  private async inWorld(x: number, y: number): Promise<Entity | undefined> {
    const { Picker } = libraryOf(this.app);
    if (!Picker) return undefined;
    const picker = pickers.get(this.app) ?? new Picker(this.app, this.width, this.height);
    pickers.set(this.app, picker);
    picker.resize(this.width, this.height);
    const { layers: all } = this.app.scene;
    for (const camera of this.cameras.toReversed()) {
      const layers = camera.layers
        .flatMap((id) => all.getLayerById(id) ?? [])
        .filter(({ name }) => name !== HANDLES);
      // It would draw what is seen through too: a sheet over it all that only catches taps.
      const unseen = layers
        .flatMap(({ meshInstances }) => meshInstances)
        .filter((mesh) => mesh.pick && isSeenThrough(mesh.node));
      for (const mesh of unseen) mesh.pick = false;
      picker.prepare(camera as unknown as Parameters<Picker["prepare"]>[0], this.app.scene, layers);
      for (const mesh of unseen) mesh.pick = true;
      // WebGPU can't answer at once; on WebGL the other one waits for a timer, and the game's stand still.
      const { isWebGPU } = this.app.graphicsDevice;
      const [hit] = isWebGPU ? await picker.getSelectionAsync(x, y) : picker.getSelection(x, y);
      let up: GraphNode | null = !hit ? null : "node" in hit ? hit.node : hit.entity;
      while (up && !isEntity(up)) up = up.parent;
      if (up) return up as Entity;
    }
    return undefined;
  }

  /** The cameras that draw one of these layers, the front one first. */
  private seenBy(layers: readonly number[]): CameraComponent[] {
    return this.cameras.filter((c) => layers.some((id) => c.layers.includes(id))).toReversed();
  }

  /** Points of the world, by the front camera that draws them. */
  private seen(points: Vec3[], layers: readonly number[]): Rect | undefined {
    for (const camera of this.seenBy(layers)) {
      const rect = this.around(
        inFront(points, camera).map((at) => {
          const { x, y } = camera.worldToScreen(at);
          return { x, y };
        }),
      );
      if (rect) return rect;
    }
    return undefined;
  }

  /** The box around points, as far as it is in the picture. */
  private around(points: Point[]): Rect | undefined {
    const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
    const [left, top] = [
      Math.max(0, ...within(xs, Math.min)),
      Math.max(0, ...within(ys, Math.min)),
    ];
    const right = Math.min(this.width, ...within(xs, Math.max));
    const bottom = Math.min(this.height, ...within(ys, Math.max));
    if (points.length === 0 || right <= left || bottom <= top) return undefined;
    return { x: left, y: top, w: right - left, h: bottom - top };
  }
}

const within = (all: number[], of: (...all: number[]) => number) =>
  all.length ? [of(...all)] : [];

function together(rects: Rect[]): Rect | undefined {
  if (rects.length === 0) return undefined;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.w));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function isSeenThrough(node: GraphNode): boolean {
  let up: GraphNode | null = node;
  while (up && !isEntity(up)) up = up.parent;
  const element = (up as Entity | null)?.element;
  return !!element && !(element.opacity > 0);
}

/** The boxes in the world that an entity's own components draw in, and their layers. */
function drawnBy(entity: Entity): { boxes: BoundingBox[]; layers: readonly number[] } {
  const { render, model, sprite, particlesystem, gsplat } = entity;
  const component = [render, model, sprite, particlesystem, gsplat].find((c) => c?.enabled);
  if (!component) return { boxes: [], layers: [] };
  const meshes: (MeshInstance | undefined)[] =
    component === sprite || component === particlesystem || component === gsplat
      ? [
          // What these draw with is not in the types.
          (component as unknown as { _meshInstance?: MeshInstance })._meshInstance ??
            particlesystem?.emitter?.meshInstance ??
            (gsplat?.instance as { meshInstance?: MeshInstance } | null)?.meshInstance,
        ]
      : ((component as { meshInstances: MeshInstance[] | null }).meshInstances ?? []);
  return {
    boxes: meshes.flatMap((mesh) => (mesh?.visible ? [mesh.aabb] : [])),
    layers: component.layers,
  };
}

function cornersOf({ center, halfExtents: half }: BoundingBox): Vec3[] {
  return Array.from({ length: 8 }, (_, i) => {
    const corner = center.clone();
    corner.x += i & 1 ? half.x : -half.x;
    corner.y += i & 2 ? half.y : -half.y;
    corner.z += i & 4 ? half.z : -half.z;
    return corner;
  });
}

/** How far before a camera a point is. */
const depth = (at: Vec3, { entity }: CameraComponent) =>
  at.clone().sub(entity.getPosition()).dot(entity.forward);

/** The points before a camera. A floor reaches behind it: there it is cut off. */
function inFront(points: Vec3[], camera: CameraComponent): Vec3[] {
  const near = camera.nearClip;
  const all = points.map((at) => ({ at, far: depth(at, camera) }));
  const front = all.filter(({ far }) => far >= near);
  const cut = all
    .filter(({ far }) => far < near)
    .flatMap((behind) =>
      front.map(({ at, far }) => at.clone().lerp(at, behind.at, (far - near) / (far - behind.far))),
    );
  return [...front.map(({ at }) => at), ...cut];
}

/** Whether a point is in a shape with corners all the way round. */
function isIn({ x, y }: Point, corners: Point[]): boolean {
  const sides = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length] as Point;
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
  });
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
}
