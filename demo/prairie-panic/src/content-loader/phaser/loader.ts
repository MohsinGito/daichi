// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * The content loader for Phaser: builds the game's own content files (screens, actors,
 * feel) into real Phaser objects. Logic stays in the game's code; these files hold what a person
 * tweaks by hand. In dev an editor can replace a file while the game runs and
 * what was built from it updates in place, so references the game holds stay valid.
 */
import type Phaser from "phaser";
import { playBeats } from "../core/beats";
import type { Config, ConfigId } from "../core/config";
import { affects, contentFromFiles, fileOf } from "../core/content";
import { built, keepCurrent, onPlay } from "../core/dev";
import type { ContentId } from "../core/ids";
import { didYouMean } from "../core/ids";
import type { Json, JsonObject } from "../core/json";
import { ContentStore } from "../core/store";
import { tuningFor } from "../core/tuning";
import { Assets } from "./assets";
import type { At } from "./feel";
import { FeelPlayer } from "./feel";
import type { LayoutHandle } from "./ui";
import { UiLayer } from "./ui";
import type { ActorObject, SceneHandle } from "./world";
import { ApplyLog, buildActor, loadScene, reconcileTree } from "./world";

type Kind = "layout" | "actor" | "feel" | "scene";
const WORD: Record<Kind, string> = {
  layout: "screen",
  actor: "actor",
  feel: "feel",
  scene: "scene",
};

interface InScene {
  ui: UiLayer;
  feel: FeelPlayer;
  actors: Set<ActorObject>;
  places: SceneHandle[];
}

export class ContentLoader {
  readonly store: ContentStore;
  private readonly assets: Assets;
  private readonly tuning: Config;
  private playSound: ((id: string) => void) | undefined;
  private scenes = new WeakMap<Phaser.Scene, InScene>();

  /** `files`: the content files by path from the game's root (an eager `import.meta.glob`). */
  constructor(files: Record<string, unknown>) {
    this.store = new ContentStore(contentFromFiles(files as Record<string, Json>));
    this.tuning = tuningFor(this.store);
    this.assets = new Assets(
      () => this.store.content,
      (m, d) => this.store.warn(m, d),
    );
    // The beats of a character's moves name feel files and sounds of the game.
    playBeats(({ at, moment, sound }) => {
      const object = at as Phaser.GameObjects.GameObject;
      if (moment && this.has(moment)) this.feel(object.scene, moment, object);
      if (sound) this.sound(object.scene, sound);
    });
    keepCurrent(files, (file) =>
      this.store.reload({ [file]: (files[file] as Json | undefined) ?? null }),
    );
    onPlay(({ id, at, scene }) => {
      if (!this.has(id)) return false;
      this.feel(scene as Phaser.Scene, id, at as At | undefined);
      return true;
    });
  }

  /**
   * How a sound that a feel or a character's move names is played: `content.sounds((id) =>
   * sound.play(id))`. Without it, it is a key the game loaded, on Phaser's own sound.
   */
  sounds(play: (id: string) => void): void {
    this.playSound = play;
  }

  private sound(scene: Phaser.Scene, id: string): void {
    if (this.playSound) this.playSound(id);
    else if (scene.cache.audio.exists(id)) scene.sound.play(id);
    else this.store.warn(`sound "${id}" plays, but the game hasn't loaded it`);
  }

  /** `theme.json`: colours, fonts, text styles and slices. The game's code may read it too. */
  get theme(): JsonObject {
    return this.store.content.tokens;
  }

  /**
   * `<id>.tuning.json`'s `values` as a live object: the same object all run, updated in place
   * when the file changes (a slider in Daichi, a save), so code that reads it at the time of use
   * always sees the current number.
   */
  config<T extends JsonObject = JsonObject>(id: string): T {
    return this.tuning.use(id as ConfigId) as unknown as T;
  }

  /** Calls `fn` after a tuning file changes: re-read values copied at boot (a pool size). */
  onConfigChange(fn: (id: string) => void): () => void {
    return this.tuning.onChange(fn);
  }

  /** Uses a preset of `<config>.tuning.json` from now on (a difficulty); `null` goes back. */
  preset(config: string, name: string | null): boolean {
    return this.tuning.preset(config as ConfigId, name);
  }

  /** The presets in use, by tuning file. */
  presets(): Record<string, string> {
    return this.tuning.activePresets();
  }

  /**
   * Opens `<id>.screen.json` over the scene, fixed to the camera. `data` fills its `@bindings`;
   * the handle's `on(bind, fn)` hears taps, `set(data)` updates it in place, `close()` removes it.
   */
  screen(scene: Phaser.Scene, id: string, data: JsonObject = {}): LayoutHandle {
    this.need("layout", id);
    return this.in(scene).ui.open(id as ContentId<"layout">, data);
  }

  /**
   * Builds `<id>.actor.json` at `x, y` as a real Phaser object: the Image or Text itself for a
   * one-part actor, a Container when it has several parts. Everything after is plain Phaser.
   */
  actor(scene: Phaser.Scene, id: string, x = 0, y = 0, props: JsonObject = {}): ActorObject {
    this.need("actor", id);
    const { actors } = this.in(scene);
    const object = buildActor({ scene, runtime: this.store, assets: this.assets }, id, props, [
      x,
      y,
    ]);
    actors.add(object);
    object.once("destroy", () => actors.delete(object));
    this.built("actor", id, object);
    return object;
  }

  /**
   * Builds `<id>.scene.json` into `scene`: what is placed where, on which layer, as the user laid
   * it out in Daichi. Code finds the parts by name (`place.get("Party/Hero")`) and adds behaviour.
   */
  scene(scene: Phaser.Scene, id: string): SceneHandle {
    this.need("scene", id);
    const made = this.in(scene);
    const handle = loadScene({ scene, runtime: this.store, assets: this.assets }, id);
    made.places.push(handle);
    this.built("scene", id, handle);
    return handle;
  }

  /**
   * Plays `<id>.feel.json` on `target` (an object, or a point). `values` fill `@bindings` in its
   * layers (`{ amount: 25 }` for a number that reads `@amount`).
   */
  feel(scene: Phaser.Scene, id: string, target?: At, values: Record<string, unknown> = {}): void {
    const feel = this.need("feel", id);
    this.in(scene).feel.play(feel, { ...values, ...(target ? { at: target } : {}) });
    this.built("feel", id, target);
  }

  /** Whether the game has this feel file; it isn't worth stopping a move for. */
  private has(feel: string): boolean {
    const known = feel in this.store.content.feel;
    if (!known) this.store.warn(`"${feel}" should play, but the game has no ${feel}.feel.json`);
    return known;
  }

  /** The file's JSON, or an error that names the closest id. */
  private need(kind: Kind, id: string): JsonObject {
    const { content } = this.store;
    const table =
      kind === "layout"
        ? content.layouts
        : kind === "actor"
          ? content.actors
          : kind === "scene"
            ? content.scenes
            : content.feel;
    const json = table[id];
    if (json) return json;
    throw new Error(
      `no ${WORD[kind]} "${id}" (the game has no ${id}.${WORD[kind]}.json)${didYouMean(id, Object.keys(table))}`,
    );
  }

  private in(scene: Phaser.Scene): InScene {
    const known = this.scenes.get(scene);
    if (known) return known;
    const ui = new UiLayer(scene, this.store, this.assets);
    // Each layout pass is announced, so an editor's hierarchy and outlines follow the screen.
    if (this.store.dev) ui.onLayout = ui.onClose = (h) => this.built("layout", h.id, h);
    const feel = new FeelPlayer(
      scene,
      this.store,
      (id) => this.sound(scene, id),
      (make) => ui.overlay(make),
      this.assets,
    );
    const actors = new Set<ActorObject>();
    const places: SceneHandle[] = [];
    // A file replaced while the game runs: actors built from it update in place.
    const off = this.store.onChange((files) => {
      const changed = new Set(files.filter((f) => affects(f, "world")));
      if (changed.size === 0) return;
      const log = new ApplyLog();
      const ctx = { scene, runtime: this.store, assets: this.assets, log };
      for (const a of [...actors]) if (a.active) reconcileTree(ctx, a, changed);
      for (const h of places) h.reconcile(ctx, changed);
      // An object the game holds had to become another kind: only a restart builds it.
      if (log.level === "restart") scene.scene.restart();
    });
    scene.events.once("shutdown", () => {
      off();
      this.scenes.delete(scene);
    });
    const made = { ui, feel, actors, places };
    this.scenes.set(scene, made);
    return made;
  }

  private built(kind: Kind, id: string, object: unknown): void {
    built({ kind, id, file: fileOf(this.store.content, kind, id), object });
  }
}
