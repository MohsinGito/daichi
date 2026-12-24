/**
 * What the dev link keeps of a Three.js game: the game's renderer, scene and camera, its content
 * files, the screens it has open, and Daichi's stage when the page shows one file alone. It
 * builds content files the way the game's own loader does. Dev only.
 */
import type { Camera, Object3D, Scene } from "three";
import { playBeats } from "../core/beats";
import type { Content } from "../core/content";
import { affects, classify } from "../core/content";
import type { LinkMode } from "../core/link";
import { playPartSound } from "../core/parts";
import { DaichiRuntime } from "../core/runtime";
import { coverOf, DomUi, layerIn } from "../dom/ui";
import { Assets } from "./assets";
import type { At } from "./feel";
import { FeelPlayer } from "./feel";
import { Loop } from "./loop";
import { Stage } from "./stage";
import type { RendererLike } from "./util";
import type { SceneHandle, WorldCtx } from "./world";
import { buildActor, data, fillActor, loadScene } from "./world";

export interface ThreeOptions {
  renderer?: RendererLike;
  scene: Scene;
  camera: Camera;
  /** What the page was opened to show; read from its address when absent. */
  mode?: LinkMode;
}

type RebuildListener = () => void;

export class DaichiThree {
  readonly runtime: DaichiRuntime;
  readonly loop = new Loop();
  readonly world: WorldCtx;
  /** Set in `?daichi=layout|actor|scene`: what Daichi's stage shows instead of the game. */
  readonly stage: Stage | undefined;
  private readonly player: FeelPlayer;
  private uiRoot_: HTMLElement | undefined;
  private layers: { game?: HTMLElement; stage?: HTMLElement; fx?: HTMLElement } = {};
  private ui_: DomUi | undefined;
  private stageUi_: DomUi | undefined;
  private scenes: SceneHandle[] = [];
  private actors = new Set<WeakRef<Object3D>>();
  private rebuildListeners = new Set<RebuildListener>();
  private quiet = 0;

  constructor(
    content: Content,
    readonly options: ThreeOptions,
  ) {
    this.runtime = new DaichiRuntime(content, options.mode);
    const assets = new Assets(
      () => this.runtime.content,
      (m, d) => this.runtime.warn(m, d),
    );
    // The beats of a character's moves on a stage play their moment and sound where it stands.
    playBeats(({ at, moment, sound }) => {
      if (moment) this.feel(moment, at as Object3D);
      if (sound) playPartSound(sound);
    });
    this.world = { runtime: this.runtime, assets, loop: this.loop, unit: 100 };
    this.player = new FeelPlayer(this.world, {
      camera: () => this.view.camera,
      canvas: () => this.options.renderer?.domElement,
      overlay: () => this.layer("fx"),
      world: () => this.view.scene,
      sound: playPartSound,
    });
    this.runtime.onChange((changed) => this.onContentChange(changed));
    const { mode, link } = this.runtime.mode;
    if (mode === "layout" || mode === "actor" || mode === "scene") {
      const game = this.layer("game");
      if (game) game.style.display = "none";
      this.stage = new Stage(this, options.renderer);
      this.stage.show();
    } else {
      this.loop.start();
    }
    if (link) void import("./devlink").then((m) => m.connect(this));
  }

  /** The element the screens and screen effects live in. */
  get uiRoot(): HTMLElement | undefined {
    if (this.uiRoot_ || typeof document === "undefined") return this.uiRoot_;
    this.uiRoot_ = coverOf(this.options.renderer?.domElement);
    return this.uiRoot_;
  }

  private layer(which: "game" | "stage" | "fx"): HTMLElement | undefined {
    const root = this.uiRoot;
    if (!root) return undefined;
    let el = this.layers[which];
    if (!el) {
      el = layerIn(root, { game: 0, stage: 1, fx: 2 }[which]);
      this.layers[which] = el;
    }
    return el;
  }

  /** The game's screens. */
  get ui(): DomUi {
    if (!this.ui_) this.ui_ = new DomUi(this.runtime, this.layer("game") as HTMLElement);
    return this.ui_;
  }

  /** The UI that is on screen: the stage's in stage modes, else the game's. */
  get shownUi(): DomUi {
    if (!this.stage) return this.ui;
    if (!this.stageUi_) this.stageUi_ = new DomUi(this.runtime, this.layer("stage") as HTMLElement);
    return this.stageUi_;
  }

  /** What is drawn: the stage's scene and camera in stage modes, else the game's. */
  get view(): { scene: Scene; camera: Camera } {
    return this.stage
      ? { scene: this.stage.scene, camera: this.stage.camera }
      : { scene: this.options.scene, camera: this.options.camera };
  }

  /** Builds scene file `id` into `scene`, and sets `camera` as the file has it. */
  load(id: string, scene: Scene, camera: Camera): SceneHandle {
    const handle = loadScene(this.world, id, scene, camera);
    this.scenes.push(handle);
    return handle;
  }

  /** The scene files built with `load`. */
  loaded(): readonly SceneHandle[] {
    return this.scenes;
  }

  /** Builds an actor file as an Object3D tree (add it where you like). */
  actor(id: string): Object3D {
    const instance = buildActor(this.world, id, {});
    this.actors.add(new WeakRef(instance));
    return instance;
  }

  /** Plays feel file `id` at an object, an element or a point, when the game has it. */
  feel(id: string, at?: At): void {
    const feel = this.runtime.content.feel[id];
    if (feel) this.player.play(feel, at ? { at } : {});
  }

  /** Called after hot reload rebuilt scenes or actors (the editor re-finds its selection). */
  onRebuild(fn: RebuildListener): () => void {
    this.rebuildListeners.add(fn);
    return () => this.rebuildListeners.delete(fn);
  }

  /** Runs `fn` (usually `runtime.patch`) without rebuilding: the objects already show it. */
  quietly(fn: () => void): void {
    this.quiet++;
    try {
      fn();
    } finally {
      this.quiet--;
    }
  }

  /** Rebuilds what a content change touches: the scene file itself, or any actor it uses. */
  private onContentChange(changed: string[]): void {
    if (this.quiet > 0) return;
    const actorsChanged = changed.some((f) => affects(f, "world") && classify(f)?.kind !== "scene");
    let any = false;
    for (const h of this.scenes) {
      if (actorsChanged || changed.includes(h.file)) {
        h.rebuild();
        any = true;
      }
    }
    if (actorsChanged) {
      for (const ref of this.actors) {
        const o = ref.deref();
        if (!o) this.actors.delete(ref);
        else if (data(o).daichiActor) {
          fillActor(this.world, o);
          any = true;
        }
      }
    }
    if (any) for (const fn of this.rebuildListeners) fn();
  }
}
