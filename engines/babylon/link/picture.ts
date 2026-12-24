/** Where things are in the picture, and what is at a point of it. In CSS pixels of the canvas. */
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import type { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import type { Scene } from "@babylonjs/core/scene";
import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import type { Button } from "@babylonjs/gui/2D/controls/button";
import type { Control } from "@babylonjs/gui/2D/controls/control";
import type { TextBlock } from "@babylonjs/gui/2D/controls/textBlock";
import type { Hooks } from "@daichi/kit";
import { libraryOf } from "./library";
import { type Item, isMesh, isShown, itemsOf, meshOf } from "./things";

type Rect = Awaited<ReturnType<NonNullable<Hooks["rects"]>>>[string];
type Place = { x: number; y: number; z: number };
/** A point as a camera sees it: `w` is how far away it is. */
type Seen = { x: number; y: number; w: number };

/** A mesh with more points is outlined by its box. */
const MOST_POINTS = 3000;
/** What has no size of its own, such as a stream of particles made by the graphics card. */
const SPOT = 24;

export class Picture {
  private readonly scene: Scene;
  private readonly width: number;
  private readonly height: number;
  private readonly cameras: Camera[];

  constructor(scene: Scene) {
    this.scene = scene;
    const canvas = scene.getEngine().getRenderingCanvas();
    this.width = canvas?.clientWidth ?? 0;
    this.height = canvas?.clientHeight ?? 0;
    const { activeCameras, activeCamera } = scene;
    this.cameras = activeCameras?.length ? activeCameras : activeCamera ? [activeCamera] : [];
  }

  /** The box around what one sees of a thing. */
  rect(item: Item): Rect | undefined {
    if (item.kind === "control") {
      const box = boxOf(item.it);
      const mesh = meshOf.get(item.ui);
      return mesh ? this.onMesh(item.ui, mesh, box) : this.onScreen(item.ui, box);
    }
    if (item.kind === "ui") return undefined;
    for (const camera of this.cameras) {
      const seen = this.points(item, camera);
      const rect = seen?.length ? this.around(seen, camera) : undefined;
      if (rect) return rect;
    }
    return undefined;
  }

  /** The id of what is in front there. */
  pick(x: number, y: number): string | undefined {
    const items = itemsOf(this.scene).filter(isShown);
    const on = (ui: AdvancedDynamicTexture, x: number, y: number) => control(items, ui, x, y);
    for (const { kind, it } of items.toReversed()) {
      if (kind !== "ui" || meshOf.has(it)) continue;
      const { width, height } = it.getSize();
      const found = on(it, (x * width) / this.width, (y * height) / this.height);
      if (found) return found;
    }
    for (const camera of this.cameras.toReversed()) {
      const { hit } = cast(this.scene, x, y, camera);
      const { pickedMesh: mesh, pickedPoint } = hit ?? {};
      const far = pickedPoint ? see(pickedPoint, camera.getTransformationMatrix()).w : Infinity;
      const front = this.front(items, x, y, camera, far);
      if (front) return front;
      if (!mesh) continue;
      for (const [ui, at] of uisOn(items, mesh)) {
        const uv = hit?.getTextureCoordinates();
        const size = ui.getSize();
        const found = uv && on(ui, uv.x * size.width, (at ? 1 - uv.y : uv.y) * size.height);
        if (found) return found;
      }
      return `node-${mesh.uniqueId}`;
    }
    return undefined;
  }

  /** The nearest sprite there that is before `far`; else particles, which nothing hides. */
  private front(items: Item[], x: number, y: number, camera: Camera, far: number) {
    const within = (rect: Rect | undefined) =>
      rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    let nearest: { id: string; far: number } | undefined;
    for (const item of items) {
      if (item.kind !== "sprite" || !within(this.rect(item))) continue;
      const { w } = see(item.it.position, camera.getTransformationMatrix());
      if (w < Math.min(far, nearest?.far ?? Infinity)) nearest = { id: item.id, far: w };
    }
    if (nearest || far < Infinity) return nearest?.id;
    return items.find((item) => item.kind === "particles" && within(this.rect(item)))?.id;
  }

  // --- the points that make its outline ---------------------------------------------------------

  private points(item: Item, camera: Camera): Seen[] | undefined {
    if (item.kind === "node") {
      const { it } = item;
      const inside = isMesh(it) && it.getTotalVertices() > 0 ? [it] : it.getChildMeshes(false);
      return inside
        .filter((mesh) => mesh.getTotalVertices() > 0 && (mesh.layerMask & camera.layerMask) !== 0)
        .flatMap((mesh) => pointsOf(mesh, camera));
    }
    if (item.kind === "sprite")
      return flat(item.it.position, item.it.width, item.it.height, camera);
    if (item.kind === "particles") {
      const { it } = item;
      const { emitter } = it;
      const from = emitter && "x" in emitter ? emitter : emitter?.getAbsolutePosition();
      const { particles, isLocal } = it as Partial<ParticleSystem>;
      const [first] = particles ?? [];
      if (first)
        return (particles ?? []).flatMap(({ position, size, scale }) =>
          flat(
            isLocal && from ? position.add(from) : position,
            size * scale.x,
            size * scale.y,
            camera,
          ),
        );
      const middle = from && see(from, camera.getTransformationMatrix());
      if (!middle || middle.w < camera.minZ) return undefined;
      const [dx, dy] = [(SPOT / this.width) * middle.w, (SPOT / this.height) * middle.w];
      return [-1, 1].map((k) => ({ ...middle, x: middle.x + k * dx, y: middle.y + k * dy }));
    }
    return undefined;
  }

  /** The box around points on the canvas, as far as it is in the picture. */
  private around(seen: Seen[], { viewport: v }: Camera): Rect | undefined {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of seen) {
      const x = (v.x + (v.width * (1 + p.x / p.w)) / 2) * this.width;
      const y = (1 - v.y - (v.height * (1 + p.y / p.w)) / 2) * this.height;
      [left, right] = [Math.min(left, x), Math.max(right, x)];
      [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
    }
    [left, top] = [Math.max(0, left), Math.max(0, top)];
    [right, bottom] = [Math.min(this.width, right), Math.min(this.height, bottom)];
    return right > left && bottom > top
      ? { x: left, y: top, w: right - left, h: bottom - top }
      : undefined;
  }

  // --- a UI's parts -----------------------------------------------------------------------------

  /** One over the whole picture. */
  private onScreen(ui: AdvancedDynamicTexture, { x, y, w, h }: Rect): Rect {
    const { width, height } = ui.getSize();
    const [sx, sy] = [this.width / width, this.height / height];
    return { x: x * sx, y: y * sy, w: w * sx, h: h * sy };
  }

  /** One drawn on a mesh: where its corners are on it. */
  private onMesh(ui: AdvancedDynamicTexture, mesh: AbstractMesh, box: Rect): Rect | undefined {
    const { width, height } = ui.getSize();
    const corners = [0, 1].flatMap((i) =>
      [0, 1].map((j) => {
        const v = (box.y + i * box.h) / height;
        return pointAt(mesh, (box.x + j * box.w) / width, turned(ui) ? 1 - v : v);
      }),
    );
    for (const camera of this.cameras) {
      const m = camera.getTransformationMatrix();
      const seen = corners.flatMap((p) => (p ? [see(p, m)] : []));
      if (seen.length === 4 && seen.every((p) => p.w >= camera.minZ))
        return this.around(seen, camera);
    }
    return undefined;
  }
}

const turned = (ui: AdvancedDynamicTexture) => ui.applyYInversionOnUpdate !== false;

function* uisOn(items: Item[], mesh: AbstractMesh): Iterable<[AdvancedDynamicTexture, boolean]> {
  for (const { kind, it } of items)
    if (kind === "ui" && meshOf.get(it) === mesh) yield [it, turned(it)];
}

/** The part of a UI in front at a point, in the UI's own pixels. */
function control(items: Item[], ui: AdvancedDynamicTexture, x: number, y: number) {
  const parts = items.flatMap((item) =>
    item.kind === "control" && item.ui === ui && ui.rootContainer.isVisible ? [item] : [],
  );
  const hit = parts.findLast(({ it }) => {
    const { children, background, thickness, textBlock } = it as Partial<Button>;
    // One sees nothing of a plain container.
    if (children && !textBlock && !background && !thickness) return false;
    const box = boxOf(it);
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  });
  return hit?.id;
}

/** Where a control was laid out, in its UI's pixels. */
function boxOf(control: Control): Rect {
  const { left, top, width, height } = control._currentMeasure;
  const text = control as Partial<TextBlock>;
  const { lines } = text;
  if (!lines?.length) return { x: left, y: top, w: width, h: height };
  // A text is as large as what it is in: its words are what one sees.
  const w = Math.min(width, Math.max(...lines.map((line) => line.width as number)));
  const line = control.fontOffset?.height ?? control.fontSizeInPixels * 1.2;
  const h = Math.min(height, lines.length * line);
  const [side, up] = [text.textHorizontalAlignment ?? 0, text.textVerticalAlignment ?? 0];
  // 0 is the start, 1 the end, 2 the middle.
  const share = [0, 1, 0.5];
  return {
    x: left + (width - w) * (share[side] ?? 0),
    y: top + (height - h) * (share[up] ?? 0),
    w,
    h,
  };
}

/** The place of a mesh that shows a point of its picture (`u`, `v` from 0 to 1). */
function pointAt(mesh: AbstractMesh, u: number, v: number): Place | undefined {
  const [at, uvs, corners] = [
    mesh.getVerticesData("position"),
    mesh.getVerticesData("uv"),
    mesh.getIndices(),
  ];
  if (!at || !uvs || !corners) return undefined;
  const { m } = mesh.getWorldMatrix();
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]] as [number, number, number];
    const uv = (k: number) => [uvs[k * 2] as number, uvs[k * 2 + 1] as number] as const;
    const [[ua, va], [ub, vb], [uc, vc]] = [uv(a), uv(b), uv(c)];
    const all = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
    const s = ((u - ua) * (vc - va) - (uc - ua) * (v - va)) / all;
    const t = ((ub - ua) * (v - va) - (u - ua) * (vb - va)) / all;
    if (!(s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6)) continue;
    const mix = (k: number) =>
      (at[a * 3 + k] as number) * (1 - s - t) +
      (at[b * 3 + k] as number) * s +
      (at[c * 3 + k] as number) * t;
    const [x, y, z] = [mix(0), mix(1), mix(2)];
    const along = (k: number) =>
      x * (m[k] as number) +
      y * (m[4 + k] as number) +
      z * (m[8 + k] as number) +
      (m[12 + k] as number);
    return { x: along(0), y: along(1), z: along(2) };
  }
  return undefined;
}

/** The first mesh on the line from a camera through a point of the picture. */
export function cast(scene: Scene, x: number, y: number, camera: Camera) {
  const { CreatePickingRay, PickWithRay } = libraryOf(scene);
  const drawn = (mesh: AbstractMesh) =>
    mesh.isEnabled() &&
    mesh.isVisible &&
    mesh.visibility > 0 &&
    (mesh.layerMask & camera.layerMask) !== 0;
  // Older releases have these only in the scene, once the game imported them.
  const ray =
    CreatePickingRay?.(scene, x, y, null, camera) ?? scene.createPickingRay(x, y, null, camera);
  const hit: PickingInfo | null = PickWithRay?.(scene, ray, drawn) ?? scene.pickWithRay(ray, drawn);
  return { ray, hit: hit?.hit ? hit : undefined };
}

// --- seen by a camera ------------------------------------------------------------------------------

export function see({ x, y, z }: Place, { m }: Matrix): Seen {
  const to = (k: number) =>
    x * (m[k] as number) +
    y * (m[4 + k] as number) +
    z * (m[8 + k] as number) +
    (m[12 + k] as number);
  return { x: to(0), y: to(1), w: to(3) };
}

/** The corners of a picture that always faces the camera; none when it is behind it. */
function flat(at: Vector3, width: number, height: number, camera: Camera): Seen[] {
  const middle = see(at, camera.getTransformationMatrix());
  if (middle.w < camera.minZ) return [];
  const { m } = camera.getProjectionMatrix();
  const [dx, dy] = [(width / 2) * (m[0] as number), (height / 2) * (m[5] as number)];
  return [-1, 1].map((k) => ({ ...middle, x: middle.x + k * dx, y: middle.y + k * dy }));
}

/** A mesh's points. What is behind the camera is cut off: a floor reaches there. */
function pointsOf(mesh: AbstractMesh, camera: Camera): Seen[] {
  const near = Math.max(camera.minZ, 0.001);
  // The points themselves, where they are what is drawn: a ball's box is too wide, and turns with it.
  const still = !mesh.skeleton && !mesh.morphTargetManager && !mesh.hasThinInstances;
  if (still && mesh.getTotalVertices() <= MOST_POINTS) {
    const at = mesh.getVerticesData("position") ?? [];
    const m = mesh.getWorldMatrix().multiply(camera.getTransformationMatrix());
    const points: Seen[] = [];
    for (let i = 0; i < at.length; i += 3)
      points.push(see({ x: at[i] as number, y: at[i + 1] as number, z: at[i + 2] as number }, m));
    if (points.length > 0 && points.every((p) => p.w >= near)) return points;
  }
  const corners = mesh
    .getBoundingInfo()
    .boundingBox.vectorsWorld.map((corner) => see(corner, camera.getTransformationMatrix()));
  const front = corners.filter((p) => p.w >= near);
  const cut = corners
    .filter((p) => p.w < near)
    .flatMap((b) =>
      front.map((a) => {
        const t = (a.w - near) / (a.w - b.w);
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: near };
      }),
    );
  return [...front, ...cut];
}
