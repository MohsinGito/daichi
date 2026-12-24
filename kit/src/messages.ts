/**
 * What a running page and Daichi say to each other over the live link (doc 04), and what a page was
 * opened to show (`?daichi=…`).
 */
import type { RuntimeIssue } from "@daichi/runtime/content/dev";
import type { Json } from "@daichi/runtime/content/json";
import type { Rect } from "@daichi/runtime/content/layout";
import type { LintIssue } from "@daichi/runtime/content/lint";
import type { PatchOp } from "@daichi/runtime/content/patch";
import type { RetentionEvent } from "@daichi/runtime/parts/retention/retention";
import type { QuitStrip } from "@daichi/runtime/parts/retention/strip";
import type { ScenarioInfo, WatchValue } from "./probes";
import type { RecordSettings } from "./recorder";
import type { Take } from "./take";
import type { ScenarioTrace } from "./trace";

export type Mode = "off" | "game" | "scene" | "actor" | "layout";

export interface LinkMode {
  mode: Mode;
  /** `scene=forest-1`. */
  scene?: string;
  /** `id=` for actor and layout modes. */
  id?: string;
  state?: string;
  device?: string;
  /** `scenario=boss` in game mode: jump to that Scenario once the game registers it (doc 28). */
  scenario?: string;
  /** `inputs=<json>` with `scenario`: what the user set for it to start with. */
  inputs?: Record<string, unknown>;
  /**
   * `edit=1` in game mode (Scene view of a Scenario): silent, and once the Scenario has run the
   * game pauses with its editor on, as with the Game view's "Edit".
   */
  edit?: boolean;
  /**
   * `frame=w,h` (CSS px): the Play device's screen, outlined on the stage canvas (which pans and
   * zooms) as what the player sees. Layout mode lays the screen out inside it instead of filling
   * the page; actor mode puts the actor in its middle.
   */
  frame?: [number, number];
  /** Emulated safe area (CSS px: top, right, bottom, left) from `safe=t,r,b,l`. */
  safe?: [number, number, number, number];
  /** The WebSocket URL to Daichi, token included. */
  link?: string;
  /** `daichiBot=1`: Daichi's headless bot plays this page (doc 22, bot runs). */
  bot?: boolean;
}

export function readMode(search: string): LinkMode {
  const q = new URLSearchParams(search);
  const raw = q.get("daichi");
  const mode: Mode =
    raw === "game" || raw === "scene" || raw === "actor" || raw === "layout" ? raw : "off";
  const out: LinkMode = { mode };
  for (const key of ["scene", "id", "state", "device", "scenario"] as const) {
    const v = q.get(key);
    if (v) out[key] = v;
  }
  const safe = q
    .get("safe")
    ?.split(",")
    .map((v) => Number(v));
  if (safe?.length === 4 && safe.every((v) => Number.isFinite(v) && v >= 0))
    out.safe = safe as [number, number, number, number];
  const frame = q
    .get("frame")
    ?.split(",")
    .map((v) => Number(v));
  if (frame?.length === 2 && frame.every((v) => Number.isFinite(v) && v > 0))
    out.frame = frame as [number, number];
  const link = q.get("daichiLink");
  if (link && /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(link)) out.link = link;
  if (mode === "game" && q.get("daichiBot") === "1") out.bot = true;
  if (mode === "game" && q.get("edit") === "1") out.edit = true;
  const inputs = q.get("inputs");
  if (out.scenario && inputs) {
    try {
      const v: unknown = JSON.parse(inputs);
      if (v && typeof v === "object" && !Array.isArray(v))
        out.inputs = v as Record<string, unknown>;
    } catch {
      // Not JSON: the Scenario starts with its defaults.
    }
  }
  return out;
}

/** Where a node came from: a content file (editable) or code (read-only, with file:line). */
export type NodeSource = { file: string; pointer: string } | { code: string };

export interface TreeNode {
  id: string;
  name: string;
  type: string;
  parent?: string;
  source: NodeSource;
  visible: boolean;
}

/** Page → Daichi. */
export type PageMessage =
  | { type: "hello"; engine: string; version: string; mode: Mode }
  | { type: "tree"; nodes: TreeNode[] }
  | { type: "select"; id: string | null }
  | { type: "rects"; rects: Record<string, Rect> }
  | { type: "lint"; issues: LintIssue[] }
  | { type: "error"; message: string; stack?: string }
  | { type: "log"; level: "log" | "info" | "warn" | "error"; message: string }
  | { type: "perf"; fps: number; ms: number; draws?: number; mem?: number }
  /** `scenario`: the Scenario the Scene view's game has settled and paused on. */
  | { type: "status"; scene?: string; layouts: string[]; paused: boolean; scenario?: string }
  /**
   * A live edit made in the canvas by the editor (doc 04, edit loop). `group` is the same for
   * every patch of one drag, so Daichi keeps one undo step per gesture.
   */
  | { type: "patch"; file: string; ops: PatchOp[]; group?: string }
  /** The editor's tool changed from a key pressed in the canvas. */
  | { type: "tool"; tool: Tool; space?: Space }
  /** A shortcut pressed in the canvas that Daichi runs (undo history lives in Daichi). */
  | { type: "command"; name: "undo" | "redo" }
  /** A problem only the running game sees (`data.missing`, `bind.unknown`, `feel.target`…). */
  | ({ type: "issue" } & RuntimeIssue)
  /** Content changed: earlier issues are dropped, the ones that remain are sent again. */
  | { type: "issue-reset" }
  /** A Scenario's picture (PNG data URL, tile size) from Scene view's open game, once settled. */
  | { type: "scenario-shot"; id: string; png: string }
  /** What a Scenario used while it ran: config values read, moments played, steps named. */
  | ({ type: "scenario-trace" } & ScenarioTrace)
  /** The situations "Show me" can jump to (doc 18), sent whenever one is registered. */
  | { type: "scenarios"; scenarios: ScenarioInfo[] }
  /** An action Daichi asked for (`action`) has run: what it said back, or why it failed. */
  | { type: "action-done"; id: string; ok: boolean; message?: string }
  /**
   * The Scenario Daichi asked for is on (`ok`), or couldn't open: it threw, or the game never
   * registered it.
   */
  | { type: "scenario-done"; id: string; ok: boolean }
  /** What the player did since the take started, when Daichi asked (`take`, doc 18). */
  | { type: "take"; take: Take }
  /** Live numbers that changed since the last report, at most 4× a second (doc 18). */
  | { type: "watch"; values: Record<string, WatchValue>; units?: Record<string, string> }
  /** Dev plays for Retention (doc 22): one player's events, batched. */
  | { type: "retention"; player: string; events: RetentionEvent[] }
  /** The last seconds before a session ended without the player moving on (doc 22). */
  | { type: "retention-strip"; player: string; strip: QuitStrip }
  /** The selected code-made object's properties (doc 25), or `id: null` when none is. */
  | { type: "props"; id: string | null; info?: CodeProps }
  /**
   * A hand edit to a code-made object (doc 25 Part B), sent on drop: Daichi rewrites the literals
   * at `site`. The game already shows `after`.
   */
  | {
      type: "code-edit";
      site: string;
      /** The object dragged, so a change Daichi can't write is put back on it alone. */
      id?: string;
      changes: CodeChange[];
      group?: string;
      label?: string;
    }
  /** Content changes the game applied (doc 25 Part E), one per batch: the strongest level used. */
  | { type: "applied"; level: ApplyLevel; files: string[]; count: number }
  /** A screenshot Daichi asked for (`capture`): the canvas as a PNG data URL (Studio, doc 08). */
  | { type: "capture-shot"; name: string; png: string }
  /** One piece of a clip being recorded (`record`): base64 MP4 or WebM, in order from 0. */
  | { type: "record-piece"; name: string; seq: number; ext: "mp4" | "webm"; data: string }
  /** The clip ended: every piece has been sent. */
  | { type: "record-end"; name: string }
  /** A screenshot or clip couldn't be made. */
  | { type: "capture-failed"; name: string; error: string }
  /**
   * The game's recorder started (Studio): its tracks as WebCodecs describes them, and how many
   * seconds Daichi keeps for "Save last…". Encoded chunks follow as binary frames.
   */
  | {
      type: "rec-config";
      tracks: Array<{
        kind: "video" | "audio";
        codec: string;
        width?: number;
        height?: number;
        sampleRate?: number;
        channels?: number;
        description?: number[];
      }>;
      replaySeconds: number;
    }
  /** A clip starts with the next chunks (a key frame first). */
  | { type: "rec-clip"; name: string }
  /** The clip ends after the chunks already sent. */
  | { type: "rec-end" }
  /** The recorder stopped. */
  | { type: "rec-stop" }
  /** A marked moment at `ts` µs on the clip's clock; `auto` when the game reported it. */
  | { type: "rec-mark"; ts: number; label: string; auto: boolean }
  /** Where the hero was in the picture: `[µs, x, y]`, x and y from 0 to 1. */
  | { type: "rec-focus"; points: number[][] };

/**
 * How a change reached the running game: `now` set it on the live objects, `rebuild` rebuilt nodes
 * into their same root objects, `restart` restarted the scene, `reload` reloaded the page.
 */
export type ApplyLevel = "now" | "rebuild" | "restart" | "reload";

/** A setter call that sets a property: `setScale(2, 3)` sets `scaleY` from argument 1. */
export interface SetterRef {
  name: string;
  arg: number;
  /** The argument that sets it when `arg` is left out (`setScale(2)` sets both from 0). */
  shared?: number;
}

/** Where the game's code can write a property of an object it makes (doc 25 Part B). */
export interface CodeMap {
  /** Position in the call that makes the object, the scene argument not counted. */
  ctorArg?: number;
  /** A key inside that argument when it is an object literal (`text(x, y, s, { fontSize })`). */
  ctorKey?: string;
  /** The key when the object is made from one object literal. */
  config?: string;
  /** Setter calls on the object, chained or later on its variable. */
  setters?: SetterRef[];
  /** A plain assignment: `dino.x = 640`. */
  assign?: string;
}

/** One property change to write into code. `code` is the property table's mapping. */
export interface CodeChange {
  prop: string;
  before: Json;
  after: Json;
  code: CodeMap;
}

/** What the inspector shows for a code-made object. */
export interface CodeProps {
  /** The engine's type (`Image`). */
  type: string;
  name: string;
  /** `src/scenes/Level.ts:2:14`; unset when untraced. */
  site?: string;
  /** Occurrence at its site and how many objects the site made. */
  n: number;
  count: number;
  values: Record<string, Json>;
}

/** Scene view tools (doc 05): hand pans, the rest edit the selection. */
export type Tool = "hand" | "move" | "rotate" | "scale" | "rect";
/** Gizmo orientation in 3D: the object's own axes or the world's (X toggles it). */
export type Space = "local" | "world";

/** Where a moment preview plays: a canvas point or a node id from the tree. */
export type MomentAt = { x: number; y: number } | { node: string };

/** Daichi → page. */
export type DaichiMessage =
  | { type: "select"; id: string | null }
  /** `snap` is the grid step in design (UI) or world pixels; 0 turns snapping off. */
  | { type: "tool"; tool: Tool; snap?: number; space?: Space }
  | { type: "grid"; show: boolean; size?: number }
  /** Frame the node in the editor camera (F). */
  | { type: "focus"; id: string }
  /** Add an actor instance at a canvas point (drag from the browser). */
  | { type: "drop"; actor: string; x: number; y: number }
  /** Find the node under a canvas point; the page answers with `select` (Game view "Pick"). */
  | { type: "pick"; x: number; y: number }
  | { type: "patch"; file: string; ops: PatchOp[] }
  | { type: "reload"; files: Record<string, Json | null> }
  | { type: "play" }
  | { type: "pause" }
  | { type: "step" }
  | { type: "timescale"; scale: number }
  | { type: "state"; layout: string; state: string }
  | { type: "moment"; id: string; at?: MomentAt }
  /** Emulated device safe area in CSS px (top, right, bottom, left). */
  | { type: "safe"; insets: [number, number, number, number] }
  /** Jump to a scenario the game registered ("Show me", doc 18). */
  | { type: "scenario"; id: string; inputs?: Record<string, unknown> }
  /** Run one of the game's actions (Play › Actions) with what the user filled in. */
  | { type: "action"; id: string; inputs?: Record<string, unknown> }
  /** Send the take so far (doc 18, side by side). */
  | { type: "take" }
  /**
   * Play a take: jump to its scenario (waiting for the game to register it), seed the random
   * and replay its inputs. Old/new values are sent first as `patch`.
   */
  | { type: "replay"; take: Take }
  /** Restart the running scene(s), keeping the page (a knob with `apply: "scene"`, doc 18). */
  | { type: "restart-scene" }
  /** Play as a new player from the next page load (Retention, doc 22). */
  | { type: "retention-new-player" }
  /**
   * Set properties on every object made at a code site (doc 25): a hand edit made elsewhere, or
   * its undo. The code file is already written.
   */
  | {
      type: "code-set";
      site: string;
      values: Record<string, Json>;
      id?: string;
    }
  /** Edit mode in the Game view: pause and let the editor select and drag code-made objects. */
  | { type: "edit"; on: boolean }
  /** Many files changed at once (a branch switch): reload the page. */
  | { type: "reload-page" }
  /** Take a screenshot of the game for Studio, saved as `name` (doc 08). */
  | { type: "capture"; name: string }
  /**
   * Record a clip of the game for Studio, saved as `name`; paused while its tab isn't showing.
   * `mark` marks a moment (`label`); `replay` starts or stops keeping the last seconds.
   */
  | {
      type: "record";
      action: "start" | "pause" | "resume" | "stop" | "mark" | "replay";
      name: string;
      settings?: Partial<RecordSettings>;
      label?: string;
    }
  /** Asset files changed on disk: reload them in place under the same keys. */
  | {
      type: "asset";
      files: Array<{ kind: "image" | "audio" | "model"; path: string }>;
    };
