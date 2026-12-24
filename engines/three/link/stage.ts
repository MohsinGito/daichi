/**
 * Stage modes for Three games (`?daichi=layout|actor|scene`, doc 04): Daichi's UI tab and Scene
 * view see one piece of content on its own. The stage has its own `THREE.Scene` and camera and
 * draws them itself; the game keeps running underneath but isn't drawn (its `renderer.render`
 * calls are ignored) and gets a zero `update` delta.
 */

import type { JsonObject } from "@daichi/runtime/content/json";
import { obj } from "@daichi/runtime/content/json";
import type { DomLayout } from "@daichi/runtime/dom/ui";
import type { Camera, Object3D } from "three";
import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
} from "three";
import type { RendererLike } from "../loader/util";
import type { SceneHandle } from "../loader/world";
import type { DaichiThree } from "./game";

/** Moves `camera` to look at `target`'s bounds from its current direction. Returns the centre. */
export function frame(camera: Camera, target: Object3D, margin = 1.4): Vector3 | undefined {
  const box = new Box3().setFromObject(target);
  if (box.isEmpty()) return undefined;
  const sphere = box.getBoundingSphere(new Sphere());
  const r = Math.max(sphere.radius, 0.25) * margin;
  const fov = ((camera as PerspectiveCamera).fov ?? 50) * (Math.PI / 180);
  const dist = r / Math.sin(fov / 2);
  const dir = camera.getWorldDirection(new Vector3()).negate();
  if (dir.lengthSq() === 0) dir.set(0, 0.4, 1);
  camera.position.copy(sphere.center).addScaledVector(dir.normalize(), dist);
  camera.lookAt(sphere.center);
  return sphere.center.clone();
}

/** Adds a soft default light when a scene has none, so standard materials aren't black. */
export function ensureLight(scene: Scene): void {
  let lit = false;
  scene.traverse((o) => {
    if ((o as { isLight?: boolean }).isLight) lit = true;
  });
  if (lit) return;
  const sky = new HemisphereLight(0xffffff, 0x404050, 1.6);
  const sun = new DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 6, 4);
  for (const l of [sky, sun]) {
    l.userData.daichiHelper = true;
    scene.add(l);
  }
}

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 0.05, 2000);
  handle: SceneHandle | undefined;
  layout: DomLayout | undefined;
  actor: Object3D | undefined;
  /** The scene view's `target` (orbit point), set by framing. */
  target = new Vector3();
  private render: (scene: Object3D, camera: Camera) => unknown;
  /** What is shown has no size yet (its model or character still loads). */
  private unseen = false;

  constructor(
    private readonly m: DaichiThree,
    renderer: RendererLike | undefined,
  ) {
    this.scene.background = new Color(0x1b1d24);
    this.camera.position.set(0, 2.5, 6);
    this.camera.lookAt(0, 0, 0);
    const orig = renderer?.render.bind(renderer);
    this.render = orig ?? (() => {});
    // The game's own frames no longer draw; the stage does.
    if (renderer) renderer.render = () => {};
    m.loop.driver = "stage";
    m.loop.onTick(() => this.draw(renderer));
    m.loop.start();
  }

  private draw(renderer: RendererLike | undefined): void {
    const canvas = renderer?.domElement;
    if (canvas) {
      const aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
      if (Math.abs(this.camera.aspect - aspect) > 1e-3) {
        this.camera.aspect = aspect;
        this.camera.updateProjectionMatrix();
      }
    }
    if (this.unseen) this.reframe();
    this.render(this.scene, this.camera);
  }

  /** Shows what the URL asks for. */
  show(): void {
    const m = this.m;
    const { mode, id, scene, state } = m.page.mode;
    if (mode === "layout" && id) {
      const states = m.page.states(id);
      const s = (states[state ?? "default"] ?? states.default ?? {}) as JsonObject;
      this.layout = m.shownUi.open(id, s);
    } else if (mode === "actor" && id) {
      this.actor = m.actor(id);
      this.scene.add(this.actor);
      ensureLight(this.scene);
      this.reframe();
    } else if (mode === "scene" && scene) {
      this.handle = m.load(scene, this.scene, this.camera);
      ensureLight(this.scene);
      if (!obj(m.page.content.scenes[scene]?.camera)?.transform) this.reframe();
      // Scene view starts paused; the editor drives it from here.
      m.loop.pause();
    }
    // Thumbnail captures shoot once the stage is built and its files have loaded.
    (globalThis as { __daichiStage?: string }).__daichiStage = "built";
  }

  reframe(): void {
    const root = this.actor ?? this.handle?.root;
    if (!root) return;
    const c = frame(this.camera, root);
    this.unseen = !c;
    if (c) this.target.copy(c);
  }
}
