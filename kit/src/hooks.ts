/**
 * How an engine joins Daichi. This file is the whole contract: read it, and you know what to write.
 *
 * Daichi puts one file of yours in the game's page while its maker works on it, before the game's
 * own code: `link/index.ts` in the engine's folder (`.daichi/engine/` in a game, `engines/<id>/` in
 * Daichi). It joins at once, and says how to look into the game when the game is there:
 *
 * ```ts
 * import { join } from "@daichi/kit";
 *
 * const daichi = join({ id: "canvas", version: "1" });
 * // …find the running game your engine's own way, then:
 * daichi.ready({
 *   canvas: () => game.canvas,
 *   game,
 *   tree: () => game.things.map((t) => ({ id: t.id, name: t.name })),
 *   rects: () => Object.fromEntries(game.things.map((t) => [t.id, t.box])),
 * });
 * ```
 *
 * Nothing of it is ever in a build of the game, and the game's code knows nothing of it.
 *
 * What is only about one game is in a second file, loaded after yours: `.daichi/game/link.ts`. It
 * hands over a running game you can't find by yourself (export a function for it), and says the
 * numbers worth watching: `watch({ score: () => game.score })`, from `@daichi/kit` too. Daichi opens
 * nothing before that file has run, so it may call `ready` once more with what only it knows. It
 * imports from yours; yours never imports it.
 *
 * **What you get for nothing.** Joining, and joining again when Daichi or the page comes back. The
 * console, crashes, frames a second. Pause, with the sound, one frame on, slower and faster:
 * Daichi holds the page's clock (`clock.ts`), so `requestAnimationFrame`, timers, `performance.now`
 * and `Date` stand still for the whole game. Opening on a Scenario, Actions, live numbers, playing
 * back what the player did, clips. The game's content files, kept current.
 *
 * **What every hook has in common**
 * - Every one is optional. One you leave out means "this can't be done here", and Daichi doesn't
 *   offer it.
 * - It is asked when the answer is needed, every time. Answer from the running game; there is
 *   nothing to report when something changes, and nothing to clean up.
 * - It may answer with a promise, for an engine outside JavaScript. Every promise must end, also when
 *   the game has gone on to something else: Daichi waits for it before it looks at the game again.
 * - One that throws doesn't stop the game: the error is in the console, once.
 * - Places and sizes are in CSS pixels, from the canvas's top left corner.
 *
 * **When the game makes a new one of itself** (a menu that starts the engine again, a hot reload),
 * call `ready` again: the newest counts. `ready({})` says that there is none now.
 */
import type { PlayAsk } from "@daichi/runtime/content/dev";
import type { Json, JsonObject } from "@daichi/runtime/content/json";
import type { LaidNode, Rect } from "@daichi/runtime/content/layout";
import type { PatchOp } from "@daichi/runtime/content/patch";
import type { CodeChange, CodeEdit, MomentAt, NodeSource, Space, Tool } from "./messages";
import type { DaichiPage } from "./page";
import type { ScenarioKit } from "./toolkit";

export type { CodeChange, CodeEdit, MomentAt, NodeSource, Space, Tool };

/** An answer now, or as soon as it is known. */
export type Soon<T> = T | Promise<T>;

/** Who joins. `id` is the engine's folder, `version` what the game runs. */
export interface Engine {
  id: string;
  version: string;
}

/** What `join` gives. What Daichi asks while the game still loads waits until `ready`. */
export interface Daichi {
  /** The game is up, and this is how to look into it. */
  ready(hooks: Hooks): void;
  /** A line for Daichi's console from somewhere `console.log` doesn't reach. */
  log(level: "log" | "info" | "warn" | "error", message: string): void;
  /** An error the page doesn't see, as one inside wasm. */
  error(message: string, stack?: string): void;
  /** What the page was opened to show, and the game's content files as they are now. */
  readonly page: DaichiPage;
}

export interface Hooks {
  // --- Pictures and clips ---

  /** What the game draws on. */
  canvas?(): HTMLCanvasElement | undefined;
  /**
   * Draws the same moment again while time stands still: after an edit, and for a picture. Left
   * out (or gone, for as long as it can't), Daichi lets the game run one frame in which no time
   * passes.
   */
  draw?: (() => void) | undefined;
  /** A PNG data URL of the game now, where there is no canvas in the page to read. */
  picture?(): Soon<string | undefined>;
  /** Small extras for clips. */
  capture?: Capture;

  // --- Scenarios and Actions ---

  /** What a Scenario's and an Action's `run` gets first. Whatever helps somebody drive the game. */
  game?: unknown;
  /**
   * Something is still on its way somewhere (a tween with an end, a fade, a file that loads).
   * Daichi waits for it before it pictures a Scenario, and `daichi.settled()` waits for it too.
   */
  busy?(): Soon<boolean>;
  /** Where a thing of the engine's is, so a Scenario can tap it: `daichi.tap(button)`. */
  point?(thing: unknown): Point | undefined;
  /** Seeds the engine's own random numbers. `Math.random` is seeded already. */
  seed?(n: number): void;

  // --- What is in the game ---

  /** The things in the game now, a parent before its children. Not the screens of `content`. */
  tree?(): Soon<Thing[]>;
  /** Where things are in the picture, by id: of `only` these, or of every one that is drawn. */
  rects?(only?: readonly string[]): Soon<Record<string, Rect>>;
  /** The id of the thing the user means by clicking there. */
  pick?(x: number, y: number): Soon<string | undefined>;
  /** The name of the scene that runs, in an engine that has scenes. */
  scene?(): string | undefined;
  /** Numbers of the last frame, as far as the engine knows them. */
  numbers?(): Numbers;

  // --- Its values ---

  /** A thing's values as they are now, in the order to show them. */
  props?(id: string): Soon<Field[] | undefined>;
  /** Changes one of them in the running game, once Daichi has written it where the thing was made. */
  set?(id: string, key: string, value: Json): Soon<void>;
  /**
   * For a thing from one of the engine's own files: what the command `write` in `engine.json` must
   * know to put these values there, as the thing has them now. Nothing for any other thing.
   */
  write?(id: string, keys: string[]): Soon<Json | undefined>;
  /**
   * A picture, sound or model changed on disk: the game shows the new one wherever it has it. Left
   * out, the page loads again.
   */
  asset?(file: AssetFile): Soon<void>;

  // --- For a game with Daichi's content loader for this engine ---

  content?: ContentHooks;

  // --- Scene view ---

  /**
   * Starts the editor: handles and dragging, in the engine's own picture. Without one, things can
   * be selected there and changed by their values.
   */
  editor?(host: EditorHost): Soon<Editor | undefined>;

  // --- Only where the engine's time is not the page's ---
  // One in wasm mostly takes its time from the page: look at a paused picture before you write these.

  /** Stops the whole game where it is, or lets it go on. */
  pause?(on: boolean): Soon<void>;
  /** One frame on, while it is stopped. */
  step?(): Soon<void>;
  /** How fast its time runs: 1 is normal. */
  speed?(times: number): Soon<void>;

  // --- Only for an engine that isn't JavaScript, or a page that isn't on Vite (`config`) ---

  /**
   * Opens the Scenario whose file (`.daichi/scenarios/<group>/<id>.scenario.ts`) has no `run`: the
   * file says its name and inputs, the engine does it. It is there when this answers. Throw what
   * went wrong: the user reads it. A chapter without a `run` comes as `<id>.<chapter>`. `daichi` is
   * what a `run` would get.
   */
  scenario?(id: string, inputs: JsonObject, daichi: ScenarioKit): Soon<unknown>;
  /**
   * The same for an Action's file without a `run`, and for a Scenario's event
   * (`<scenario>:<event>`). What it gives is shown to the user.
   */
  action?(id: string, inputs: JsonObject): Soon<unknown>;
  /**
   * The `values` of `<id>.tuning.json`, whole: each file once after `ready`, before anything is
   * opened in the game, then each time one changes. A game on Vite that imports the file needs no
   * hook: the kit puts the new numbers into the object it imported.
   */
  config?(id: string, values: JsonObject): Soon<unknown>;
}

export interface Point {
  x: number;
  y: number;
}

/** One thing in the game. */
export interface Thing {
  /** Any text that stays the same as long as the thing lives. */
  id: string;
  name: string;
  /** The engine's own word for what it is (`Sprite`, `Mesh`). */
  type?: string;
  /** The id of the thing it is inside. */
  parent?: string;
  /** Left out: it is. */
  visible?: boolean;
  /**
   * Where it was made: `{ file, pointer }` in a content file, or `{ code }`, the line that made it
   * (`src/scenes/Level.ts:2:14`), or its place in one of the engine's own files, after a `#`
   * (`scenes/main.level#Player`). Daichi can write a changed value back only where it knows this.
   * In JavaScript the kit finds the line: call `madeHere(thing)` while the game's code makes it, then
   * `madeBy(thing)` is the line.
   */
  source?: NodeSource;
}

/**
 * One value of a thing. `key` and `value` are enough: a number, words or a switch is seen from the
 * value. The rest makes it nicer to read and to type.
 *
 * Whether the user can change it isn't yours to say for a thing that code made: Daichi writes a value
 * where it stands there, and shows it as text when it finds no such place. Only of a thing from one
 * of the engine's own files you know it yourself (`fixed`).
 */
export interface Field {
  /** Its name in code (`scaleX`), and in the engine's `code.json`. `x`, `y` and `z` are the place. */
  key: string;
  value: Json;
  /** What it is called. Left out: `key` in words (`fillColor` is "Fill color"). */
  label?: string;
  /**
   * Values with the same `row` stand side by side under it, each with its `label`: X, Y and Z.
   * "Position", "Rotation" and "Scale" are the ones the handles in Scene view change.
   */
  row?: string;
  /** The heading it stands under. Left out: the thing's type. */
  group?: string;
  /** One line about it, for somebody who points at its name. */
  about?: string;
  /** A colour: a number (`0xff8800`) or as CSS writes it (`#ff8800`). */
  kind?: "color";
  /** Shown behind a number: `°`. */
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  /** The only values it can have. */
  options?: string[];
  /** Of a thing from one of the engine's own files: why the user can't change it there, in words. */
  fixed?: string;
}

export interface Numbers {
  /** Where each camera is, and its zoom. */
  cameras?: { name: string; x: number; y: number; z?: number; zoom: number }[];
  /** How fast the game itself makes its time run: near 0 in a hit stop. */
  timeScale?: number;
  /** Draw calls. */
  draws?: number;
}

export interface AssetFile {
  kind: "image" | "audio" | "model";
  /** As the game's content names it (`assets/ui/gem.png`). */
  path: string;
}

export interface Capture {
  /** Hides debug drawing, or the game's UI; what it gives shows them again. */
  hide?(what: { debug: boolean; ui: boolean }): () => void;
  /** Where the hero is in the picture, from 0 to 1 each way, to cut the clip to another shape. */
  focus?(): Point | undefined;
}

export interface ContentHooks {
  /** The screens that are open, from the back to the front. Daichi lists, outlines and checks them. */
  screens(): Screen[];
  /**
   * What the game's loader takes as the place of a moment: a thing or a point of the page, or
   * where it plays by itself.
   */
  place(at: MomentAt | undefined): Pick<PlayAsk, "at" | "scene">;
  /** Plays a moment on Daichi's own stage, where no game is there to play it. */
  play(ask: PlayAsk): void;
}

/** One open screen file. */
export interface Screen {
  /** The file's name: `shop` for `shop.screen.json`. */
  id: string;
  /** Its parts as they are laid out now. */
  parts(): readonly LaidNode[];
  /** Its size, in the pixels its file is written in. */
  size: { w: number; h: number };
  /** Where a part is in the picture. */
  rect(trail: string): Rect | undefined;
  /** Shows other data in it. */
  show(data: JsonObject): void;
}

/** What Daichi asks of the editor in the picture. Keys for tools, undo and the rest are Daichi's. */
export interface Editor {
  /** The user selected something, in the list or by a click. */
  select(id: string | null): void;
  /**
   * `snap` is the grid's step in the engine's `unit` (0: none; left out: the editor's own),
   * `space` the handles' axes.
   */
  tool(tool: Tool, options: { snap?: number; space: Space }): void;
  grid?(show: boolean): void;
  /** Brings a thing into view. */
  focus?(id: string): void;
  /** Adds an actor where it was dropped. */
  drop?(actor: string, at: Point): void;
  /** The game it edits is gone. */
  close?(): void;
}

/**
 * What the editor asks of Daichi. The game stands still while it is edited, and `draw` shows the
 * editor's handles too: put them where the engine draws.
 */
export interface EditorHost {
  /**
   * An element right over the canvas, for the editor's own listeners: nothing the user does there
   * reaches the game. A click selects what `pick` says, unless the editor called
   * `preventDefault()` on its `pointerdown`.
   */
  surface(): HTMLElement;
  /** The user selected it in the picture. */
  select(id: string | null): void;
  /** One change to a content file, from the press to the release. */
  edit(file: string, group?: string): Edit;
  /** The user changed values of a thing that code made: Daichi writes them where it was made. */
  code(edit: CodeEdit): void;
  /**
   * Which values of a thing that code made Daichi can write, by key. Show handles for these alone:
   * the others would jump back. Left out: not known yet, as just after it was selected.
   */
  writable(id: string): readonly string[] | undefined;
  /** Something moved in the picture: it is drawn again, and Daichi looks. */
  look(): void;
}

/** One change to a content file: one step to undo, however long the drag is. */
export interface Edit {
  /**
   * Changes the file, in the running game and in Daichi. `shown`: the picture shows it already,
   * so the game takes the file only when the edit ends.
   */
  change(ops: PatchOp[], shown?: "shown"): void;
  end(): void;
}
