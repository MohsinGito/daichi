/**
 * Daichi's Phaser plugin: the dev link puts it in the running game and Daichi's own stage page in
 * its stage. It knows the scenes that run, draws the game's content files on a stage
 * (`?daichi=layout|actor|scene`) and connects the live link. Dev only.
 */

import { DaichiPage } from "@daichi/kit/page";
import { playPartSound } from "@daichi/kit/parts";
import { playBeats } from "@daichi/runtime/content/beats";
import type { Content } from "@daichi/runtime/content/content";
import { affects } from "@daichi/runtime/content/content";
import type { JsonObject } from "@daichi/runtime/content/json";
import Phaser from "phaser";
import { Assets } from "../loader/assets";
import type { At } from "../loader/feel";
import { FeelPlayer } from "../loader/feel";
import { UiLayer } from "../loader/ui";
import type { ActorObject, ApplyLevel, SceneHandle, WorldCtx } from "../loader/world";
import { ApplyLog, buildActor, loadScene, reconcileTree, strongest } from "../loader/world";
import { pointToCanvas } from "./pick";
import { buildSceneFile, sceneFile } from "./sceneFiles";
import { watchSites } from "./sites";

/** One batch of content changes as the game applied it (doc 25 Part E). */
export interface Applied {
  level: ApplyLevel;
  files: string[];
  count: number;
}

export const GLOBAL_KEY = "daichi";
const SCENE_KEY = "daichiScene";
const STAGE_KEY = "__daichi_stage";

const games = new WeakMap<Phaser.Game, DaichiGame>();

/** One per game: what Daichi knows of it, shared assets, and its scenes. */
export class DaichiGame extends Phaser.Plugins.BasePlugin {
  page!: DaichiPage;
  assets!: Assets;
  readonly scenes = new Set<DaichiScene>();
  /** Called once per batch of content changes, after every scene applied it (the dev link). */
  onApplied?: (applied: Applied) => void;
  private pending: Applied | undefined;

  /** The Phaser game this plugin belongs to. */
  get phaserGame(): Phaser.Game {
    return this.game;
  }

  static of(game: Phaser.Game): DaichiGame | undefined {
    return games.get(game);
  }

  override init(data: { content: Content }): void {
    // The beats of a character's moves on a stage play their moment and sound where it stands.
    playBeats(({ at, moment, sound }) => {
      const sprite = at as Phaser.GameObjects.GameObject;
      if (moment) this.sceneOf(sprite.scene)?.feel(moment, sprite);
      if (sound) playPartSound(sound);
    });
    this.page = new DaichiPage(data.content);
    this.assets = new Assets(
      () => this.page.content,
      (m, d) => this.page.warn(m, d),
    );
    // Registered before any scene's listener, so every batch gets one report.
    this.page.onChange((files) => this.noteApplied(files, "now", 0));
    games.set(this.game, this);
    this.pluginManager.installScenePlugin(SCENE_KEY, DaichiScene as never, SCENE_KEY);
  }

  override start(): void {
    const { mode, link } = this.page.mode;
    if (mode === "layout" || mode === "actor" || mode === "scene") {
      // Replace the game's scenes with a stage showing one piece of content (doc 04, modes).
      this.game.events.once(Phaser.Core.Events.READY, () => {
        for (const s of this.game.scene.getScenes(false)) this.game.scene.stop(s.sys.settings.key);
        this.game.scene.add(STAGE_KEY, StageScene, true);
      });
    }
    if (link) void import("./devlink").then((m) => m.connect(this));
  }

  /** What Daichi knows of a scene that runs. */
  sceneOf(scene: Phaser.Scene): DaichiScene | undefined {
    for (const s of this.scenes) if (s.phaserScene === scene) return s;
    return undefined;
  }

  /** Adds to the current batch's report; it goes out once the batch is applied everywhere. */
  noteApplied(files: readonly string[], level: ApplyLevel, count: number): void {
    if (this.pending) {
      const p = this.pending;
      p.level = strongest(p.level, level);
      p.count += count;
      for (const f of files) if (!p.files.includes(f)) p.files.push(f);
      return;
    }
    this.pending = { level, files: [...files], count };
    queueMicrotask(() => {
      const p = this.pending;
      this.pending = undefined;
      if (p) this.onApplied?.(p);
    });
  }

  /** The topmost running scene, for moments that come from outside a scene. */
  activeScene(): Phaser.Scene {
    const active = this.game.scene.getScenes(true);
    return (active[0] ?? this.game.scene.getScenes(false)[0]) as Phaser.Scene;
  }
}

/** One scene of the game: its open screens, and what a stage built in it. */
export class DaichiScene {
  private readonly game: DaichiGame;
  ui!: UiLayer;
  private player!: FeelPlayer;
  private scenes: SceneHandle[] = [];
  private actors = new Set<ActorObject>();

  constructor(readonly phaserScene: Phaser.Scene) {
    // The scene plugin is installed by the game's own.
    const g = DaichiGame.of(phaserScene.sys.game) as DaichiGame;
    this.game = g;
    if (g.page.mode.link) watchSites(phaserScene);
    phaserScene.sys.events.on(Phaser.Scenes.Events.START, this.setup, this);
    phaserScene.sys.events.once(Phaser.Scenes.Events.DESTROY, () => g.scenes.delete(this));
  }

  /** Fresh UI layer and feel player each time the scene (re)starts. */
  private setup(): void {
    const scene = this.phaserScene;
    this.ui = new UiLayer(scene, this.game.page, this.game.assets);
    this.player = new FeelPlayer(
      scene,
      this.game.page,
      playPartSound,
      (make) => this.ui.overlay(make),
      this.game.assets,
    );
    this.scenes = [];
    this.actors.clear();
    this.game.scenes.add(this);
    // Content edits (hot reload, Scene view, undo) update world nodes in place.
    const off = this.game.page.onChange((files) => {
      const changed = new Set(files.filter((f) => affects(f, "world")));
      if (changed.size === 0) return;
      const log = new ApplyLog();
      const ctx = { ...this.worldCtx(), log };
      for (const h of this.scenes) h.reconcile(ctx, changed);
      for (const p of this.builtActors()) reconcileTree(ctx, p, changed);
      this.game.noteApplied([...changed], log.level, log.count);
      // An object the game holds had to become another kind: only a restart builds it.
      if (log.level === "restart") scene.scene.restart();
    });
    scene.sys.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      this.game.scenes.delete(this);
      this.scenes = [];
      this.actors.clear();
    });
  }

  /** Builds scene file `id` here. */
  load(id: string): void {
    this.scenes.push(loadScene(this.worldCtx(), id));
  }

  /** The scene files built here. */
  loaded(): readonly SceneHandle[] {
    return this.scenes;
  }

  /** Builds actor `id` here; edits to its file update it in place. */
  actor(id: string): ActorObject {
    const actor = buildActor(this.worldCtx(), id, {}, [0, 0]);
    this.actors.add(actor);
    actor.once("destroy", () => this.actors.delete(actor));
    return actor;
  }

  /** Actors built with `actor()` that are still alive. */
  builtActors(): ActorObject[] {
    return [...this.actors].filter((p) => p.active);
  }

  /** Plays feel file `id` at an object or a point, when the game has it. */
  feel(id: string, at?: At): void {
    const feel = this.game.page.content.feel[id];
    if (feel) this.player.play(feel, at ? { at } : {});
  }

  private worldCtx(): WorldCtx {
    return { scene: this.phaserScene, runtime: this.game.page, assets: this.game.assets };
  }
}

/** Shows one layout, actor or scene file for Daichi (UI tab, Scene view, lint). */
class StageScene extends Phaser.Scene {
  private stage!: DaichiScene;

  constructor() {
    super(STAGE_KEY);
  }

  create(): void {
    const g = DaichiGame.of(this.game);
    const stage = g?.sceneOf(this);
    if (!g || !stage) return;
    this.stage = stage;
    this.cameras.main.setBackgroundColor("#1b1d24");
    const { mode, id, scene, state, frame } = g.page.mode;
    if (mode === "layout" && id) {
      if (frame) this.stageScreen(frame, g.page.mode.safe);
      const states = g.page.states(id);
      const data = (states[state ?? "default"] ?? states.default ?? {}) as JsonObject;
      stage.ui.open(id, data);
    } else if (mode === "actor" && id) {
      // The actor sits at its own position inside a centred stage, so edits to its root
      // transform show as they will in a scene.
      const middle = this.add.container(0, 0).setData("daichi:stage", true);
      middle.add(stage.actor(id));
      // On the device's screen (Scene view), the middle of the game's view; else the canvas's.
      const { design } = g.page.content;
      const place = () =>
        frame
          ? middle.setPosition(design.width / 2, design.height / 2)
          : middle.setPosition(this.scale.width / 2, this.scale.height / 2);
      place();
      if (!frame) this.scale.on("resize", place);
    } else if (mode === "scene" && scene) {
      // A scene file in the game's code (doc 29) runs on its own; else a content scene.
      const file = sceneFile(scene);
      if (file) {
        void file()
          .then((mod) => buildSceneFile(this, mod))
          .catch((err: unknown) =>
            g.page.warn(
              `scene file ${scene}: ${err instanceof Error ? err.message : String(err)}`,
              { code: "scene.failed" },
            ),
          )
          .then(() => this.built(mode));
        return;
      }
      stage.load(scene);
    }
    this.built(mode);
  }

  private built(mode: string): void {
    if (mode === "scene") {
      // Scene view starts paused; the editor (doc 05) drives it from here.
      this.time.paused = true;
      this.tweens.pauseAll();
    }
    // Thumbnail captures shoot once the stage is built and its files have loaded.
    (globalThis as { __daichiStage?: string }).__daichiStage = "built";
  }

  /** The device screen `frame=w,h` asks for, on the stage at the world origin. */
  private screen: [number, number] | undefined;

  /**
   * Puts the screen on the stage like an actor (Scene view): the device's area in the world,
   * framed by the camera, and the UI following the camera as it pans and zooms.
   */
  private stageScreen([w, h]: [number, number], safe?: [number, number, number, number]): void {
    this.screen = [w, h];
    // The editor outlines the screen, as it does in a scene; here only the safe area shows.
    const gfx = this.add.graphics().setDepth(-1e8).setData("daichi:editor", true);
    if (safe) {
      const [t, r, b, l] = safe;
      gfx.fillStyle(0xff5050, 0.08);
      gfx.fillRect(0, 0, w, t).fillRect(0, h - b, w, b);
      gfx.fillRect(0, t, l, h - t - b).fillRect(w - r, t, r, h - t - b);
    }
    const cam = this.cameras.main;
    cam.setZoom(Math.min(cam.width / (w * 1.1), cam.height / (h * 1.1), 2));
    cam.centerOn(w / 2, h / 2);
    this.update();
  }

  override update(): void {
    if (!this.screen) return;
    const cam = this.cameras.main;
    const p = pointToCanvas(cam, 0, 0);
    const [w, h] = this.screen;
    this.stage.ui.stageView({ w, h, x: p.x, y: p.y, zoom: cam.zoom });
  }
}
