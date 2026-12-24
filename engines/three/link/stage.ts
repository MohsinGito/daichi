/**
 * Daichi's own stage for one scene, actor or screen of a Three.js game: a renderer, scene and camera
 * of its own over the game's page. It builds the files the way the game's loader does, and builds
 * them again as they change.
 */
import type { DaichiPage } from "@daichi/kit/page";
import { playPartSound } from "@daichi/kit/parts";
import { type DrawStage, stageBuilt } from "@daichi/kit/stage";
import { playBeats } from "@daichi/runtime/content/beats";
import { affects, classify, fileOf } from "@daichi/runtime/content/content";
import { type JsonObject, obj } from "@daichi/runtime/content/json";
import { type DomLayout, DomUi, layerIn } from "@daichi/runtime/dom/ui";
import {
  Box3,
  type Camera,
  Color,
  DirectionalLight,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from "three";
import { Assets } from "../loader/assets";
import { type At, FeelPlayer } from "../loader/feel";
import { GameCharacters } from "../loader/gameCharacters";
import { Loop } from "../loader/loop";
import { buildActor, fillActor, loadScene, type SceneHandle, type WorldCtx } from "../loader/world";
import { hooks } from "./hooks";
import { ownOf } from "./things";

export const draw: DrawStage = ({ daichi, rigs, parent, width, height, pixelRatio }) => {
  new GameCharacters(rigs);
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(pixelRatio);
  parent.append(renderer.domElement);
  const stage = new Stage(daichi.page, renderer, parent);
  const resize = (w: number, h: number) => {
    renderer.setSize(w / pixelRatio, h / pixelRatio);
    stage.camera.aspect = w / h;
    stage.camera.updateProjectionMatrix();
  };
  resize(width, height);
  stage.show();
  const { scene, camera } = stage;
  const again = () => renderer.render(scene, camera);
  daichi.ready(
    hooks(
      daichi.page,
      () => ({ renderer, scene, camera, again }),
      () => (stage.screen ? [stage.screen] : []),
      stage,
    ),
  );
  stageBuilt();
  return resize;
};

/** Moves `camera` to look at all of `target` from where it looks now; gives the middle of it. */
export function frame(camera: Camera, target: Object3D, margin = 1.4): Vector3 | undefined {
  const box = new Box3().setFromObject(target);
  if (box.isEmpty()) return undefined;
  const { center, radius } = box.getBoundingSphere(new Sphere());
  const fov = ((camera as PerspectiveCamera).fov ?? 50) * (Math.PI / 180);
  const distance = (Math.max(radius, 0.25) * margin) / Math.sin(fov / 2);
  const back = camera.getWorldDirection(new Vector3()).negate();
  camera.position.copy(center).addScaledVector(back, distance);
  camera.lookAt(center);
  return center.clone();
}

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 0.05, 2000);
  /** The point the camera looks at. */
  readonly target = new Vector3();
  /** The screen it shows. */
  screen: DomLayout | undefined;
  private readonly loop = new Loop();
  private readonly world: WorldCtx;
  private readonly player: FeelPlayer;
  private loaded: SceneHandle | undefined;
  private actor: Object3D | undefined;
  /** What is shown has no size yet (its model or character still loads). */
  private unseen = false;

  constructor(
    private readonly page: DaichiPage,
    renderer: WebGLRenderer,
    private readonly parent: HTMLElement,
  ) {
    this.scene.background = new Color(0x1b1d24);
    this.camera.position.set(0, 2.5, 6);
    this.camera.lookAt(0, 0, 0);
    const assets = new Assets(
      () => page.content,
      (message, detail) => page.warn(message, detail),
    );
    this.world = { runtime: page, assets, loop: this.loop, unit: 100 };
    const effects = layerIn(parent, 2);
    this.player = new FeelPlayer(this.world, {
      camera: () => this.camera,
      canvas: () => renderer.domElement,
      overlay: () => effects,
      world: () => this.scene,
      sound: playPartSound,
    });
    // The beats of a character's moves play their moment and sound where it stands.
    playBeats(({ at, moment, sound }) => {
      if (moment) this.feel(moment, at as Object3D);
      if (sound) playPartSound(sound);
    });
    page.onChange((changed) => this.rebuild(changed));
    this.loop.onTick(() => {
      if (this.unseen) this.look();
      renderer.render(this.scene, this.camera);
    });
    this.loop.start();
  }

  /** The content file it shows. */
  get file(): string | undefined {
    const { mode, id = "", scene = "" } = this.page.mode;
    const { content } = this.page;
    if (mode === "layout") return fileOf(content, "layout", id);
    if (mode === "actor") return fileOf(content, "actor", id);
    return fileOf(content, "scene", scene);
  }

  /** What `/root` of the file is built as; nothing for a screen. */
  get root(): Object3D | undefined {
    return this.loaded?.root ?? this.actor?.children[0];
  }

  /** Shows what the page's address asks for. */
  show(): void {
    const { mode, id = "", scene = "", state = "default" } = this.page.mode;
    if (mode === "layout") {
      const states = this.page.states(id);
      const data = (states[state] ?? states.default ?? {}) as JsonObject;
      this.screen = new DomUi(this.page, layerIn(this.parent, 1)).open(id, data);
      return;
    }
    if (mode === "actor") {
      this.actor = buildActor(this.world, id);
      this.scene.add(this.actor);
    } else this.loaded = loadScene(this.world, scene, this.scene, this.camera);
    this.light();
    // A scene file may say where its camera stands.
    if (mode === "actor" || !obj(this.page.content.scenes[scene]?.camera)?.transform) this.look();
  }

  /** Plays feel file `id` at an object, an element or a point, when the game has it. */
  feel(id: string, at?: At): void {
    const feel = this.page.content.feel[id];
    if (feel) this.player.play(feel, at ? { at } : {});
  }

  private look(): void {
    const middle = this.root && frame(this.camera, this.root);
    this.unseen = !middle;
    if (middle) this.target.copy(middle);
  }

  /** A soft light when it shows something that has none, so it isn't black. */
  private light(): void {
    let lit = false;
    this.scene.traverse((o) => {
      if ((o as { isLight?: boolean }).isLight) lit = true;
    });
    if (lit) return;
    const sun = new DirectionalLight(0xffffff, 1.8);
    sun.position.set(3, 6, 4);
    this.scene.add(ownOf(new HemisphereLight(0xffffff, 0x404050, 1.6)), ownOf(sun));
  }

  private rebuild(changed: readonly string[]): void {
    const actors = changed.some((f) => affects(f, "world") && classify(f)?.kind !== "scene");
    if (this.loaded) {
      if (actors || changed.includes(this.loaded.file)) this.loaded.rebuild();
    } else if (this.actor && actors) fillActor(this.world, this.actor);
  }
}
