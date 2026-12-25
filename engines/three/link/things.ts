/**
 * What is in a Three.js scene, for Daichi: the parts its content files made, each with its place in
 * the file, and the objects the game's code added to the scene itself.
 */
import type { Thing } from "@daichi/kit";
import type { Rect } from "@daichi/runtime/content/layout";
import {
  Box3,
  type Camera,
  type Object3D,
  Plane,
  Raycaster,
  type Scene,
  Vector2,
  Vector3,
} from "three";
import { data } from "../loader/world";

export interface Found {
  object: Object3D;
  thing: Thing;
}

/** Marks an object Daichi put in the scene: a light on its stage, a handle of its editor. */
export function ownOf<T extends Object3D>(object: T): T {
  object.userData.daichiOwn = true;
  return object;
}

export function find(scene: Scene): Found[] {
  const found: Found[] = [];
  const ids = new Set<string>();
  const add = (object: Object3D, parent: string | undefined): string => {
    const { daichiOrigin: origin, daichiName, daichiType } = data(object);
    const base = origin ? `${origin.file}#${origin.pointer}` : `code:${object.uuid}`;
    let id = base;
    for (let i = 2; ids.has(id); i++) id = `${base}~${i}`;
    ids.add(id);
    found.push({
      object,
      thing: {
        id,
        name: daichiName ?? (object.name || object.type),
        type: daichiType ?? object.type,
        ...(parent !== undefined && { parent }),
        visible: object.visible,
        ...(origin && { source: { file: origin.file, pointer: origin.pointer } }),
      },
    });
    return id;
  };
  /** The parts of a content file in `object`. */
  const parts = (object: Object3D, parent: string | undefined) => {
    for (const child of object.children)
      if (data(child).daichiName) parts(child, add(child, parent));
  };
  /** The actors the game's code put inside its own groups. */
  const actors = (object: Object3D, parent: string) => {
    for (const child of object.children)
      if (data(child).daichiActor) parts(child, parent);
      else actors(child, parent);
  };
  for (const object of scene.children) {
    const { daichiScene, daichiActor } = data(object);
    if (object.userData.daichiOwn) continue;
    if (daichiScene || daichiActor) parts(object, undefined);
    else actors(object, add(object, undefined));
  }
  return found;
}

const isShown = (object: Object3D | null): boolean =>
  !object || (object.visible && isShown(object.parent));

/** The camera's picture on the canvas, in CSS pixels. */
export class Picture {
  private readonly ray = new Raycaster();

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly canvas: HTMLCanvasElement,
  ) {}

  /** The box around an object; nothing when it has no size or reaches behind the camera. */
  rect(object: Object3D): Rect | undefined {
    const box = new Box3().setFromObject(object);
    if (box.isEmpty()) return undefined;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const corner = new Vector3(x, y, z).project(this.camera);
          if (corner.z > 1) return undefined;
          left = Math.min(left, ((corner.x + 1) / 2) * width);
          right = Math.max(right, ((corner.x + 1) / 2) * width);
          top = Math.min(top, ((1 - corner.y) / 2) * height);
          bottom = Math.max(bottom, ((1 - corner.y) / 2) * height);
        }
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  /** The id of the thing in front there; of `file`'s own parts, when the page shows it alone. */
  pick(x: number, y: number, file: string | undefined): string | undefined {
    const things = new Map(find(this.scene).map((f) => [f.object, f.thing]));
    for (const hit of this.hits(x, y)) {
      if (!isShown(hit.object)) continue;
      let nearest: string | undefined;
      for (let object: Object3D | null = hit.object; object; object = object.parent) {
        const thing = things.get(object);
        if (!thing) continue;
        nearest ??= thing.id;
        if (file && thing.source && "file" in thing.source && thing.source.file === file)
          return thing.id;
      }
      if (nearest) return nearest;
    }
    return undefined;
  }

  /** The point of the world there: on what is in front, else on the ground (y = 0). */
  worldAt(x: number, y: number): Vector3 {
    const [hit] = this.hits(x, y);
    if (hit) return hit.point;
    const ground = new Plane(new Vector3(0, 1, 0), 0);
    return this.ray.ray.intersectPlane(ground, new Vector3()) ?? new Vector3();
  }

  private hits(x: number, y: number) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    this.ray.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera);
    return this.ray.intersectObjects(
      this.scene.children.filter((object) => !object.userData.daichiOwn),
      true,
    );
  }
}
