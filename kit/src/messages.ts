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
import type { Line } from "./console";
import type { AssetFile, Field } from "./hooks";
import type { RecordSettings } from "./recorder";
import type { ScenarioInfo } from "./scenarios";
import type { Take } from "./take";
import type { ScenarioTrace } from "./trace";
import type { WatchValue } from "./watches";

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
   * `edit=1` in game mode (Scene view of the game): silent, and once the Scenario is there, or
   * without one the game shows something, it stands still with its editor on.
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

/** Where a thing came from: a content file (editable), or a line of code, or of the engine's file. */
export type NodeSource = { file: string; pointer: string } | { code: string };

/** One line of the list of what is in the game. */
export interface TreeNode {
  id: string;
  name: string;
  type: string;
  parent?: string;
  source: NodeSource;
  visible: boolean;
}

/**
 * Page → Daichi: how something is now. Each is whole, sent when it changed (`Link.tell`), and sent
 * again when Daichi comes back.
 */
export type PageState =
  | { type: "hello"; engine: string; version: string; mode: Mode }
  | { type: "tree"; nodes: TreeNode[] }
  /** Outlines in CSS px of the page: of everything while the game stands still, else of what Daichi draws. */
  | { type: "rects"; rects: Record<string, Rect> }
  | { type: "lint"; issues: LintIssue[] }
  /** Problems only the running game sees (`data.missing`, `bind.unknown`, `feel.target`…). */
  | { type: "issues"; issues: RuntimeIssue[] }
  /**
   * `up`: the engine has said that the game is there (`ready`). `scenario`: the Scenario the Scene
   * view's game stands still on; "" at the game's own start.
   */
  | {
      type: "status";
      up: boolean;
      scene?: string;
      layouts: string[];
      paused: boolean;
      scenario?: string;
    }
  /** The situations "Show me" can jump to (doc 18). */
  | { type: "scenarios"; scenarios: ScenarioInfo[] }
  /** The game's live numbers (doc 18). */
  | { type: "watch"; values: Record<string, WatchValue>; units: Record<string, string> }
  /** The values of the selected thing that code made (doc 25); `id: null` when none is selected. */
  | { type: "props"; id: string | null; fields: Field[] };

/** Page → Daichi: something that happened, sent once (`Link.send`). */
export type PageEvent =
  /** The user clicked it in the picture. */
  | { type: "select"; id: string | null }
  | { type: "log"; level: Line["level"]; message: string; stack?: string }
  | { type: "perf"; fps: number; ms: number; draws?: number; mem?: number }
  /**
   * A live edit made in the picture by the editor (doc 04, edit loop). `group` is the same for
   * every patch of one drag, so Daichi keeps one undo step per gesture.
   */
  | { type: "patch"; file: string; ops: PatchOp[]; group: string }
  /**
   * A hand edit to a thing code made (doc 25 Part B), sent on drop: Daichi rewrites the literals
   * at `site`. The game already shows `after`.
   */
  | ({ type: "code-edit" } & CodeEdit)
  /** The editor's tool changed from a key pressed in the picture. */
  | { type: "tool"; tool: Tool; space?: Space }
  /** A shortcut pressed in the picture that Daichi runs (undo history lives in Daichi). */
  | { type: "command"; name: "undo" | "redo" }
  /** A Scenario's picture (PNG data URL, tile size) from this open game, once settled. */
  | { type: "scenario-shot"; id: string; png: string }
  /** What a Scenario used while it ran: config values read, moments played, steps named. */
  | ({ type: "scenario-trace" } & ScenarioTrace)
  /** An action Daichi asked for (`action`) has run: what it said back, or why it failed. */
  | { type: "action-done"; id: string; ok: boolean; message?: string }
  /** The Scenario Daichi asked for is on (`ok`), or why it isn't; `id` "" is the game's own start. */
  | { type: "scenario-done"; id: string; ok: boolean; reason?: string }
  /** What the player did since the take started, when Daichi asked (`take`, doc 18). */
  | { type: "take"; take: Take }
  /** Dev plays for Retention (doc 22): one player's events, batched. */
  | { type: "retention"; player: string; events: RetentionEvent[] }
  /** The last seconds before a session ended without the player moving on (doc 22). */
  | { type: "retention-strip"; player: string; strip: QuitStrip }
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

/** One value to write into code. Where it stands there, the engine's `code.json` says. */
export interface CodeChange {
  prop: string;
  before: Json;
  after: Json;
}

/** What a hand edit changes where code made a thing. */
export interface CodeEdit {
  /** The line that made it (`src/scenes/Level.ts:2:14`). */
  site: string;
  /** The thing itself, so a change Daichi can't write is put back on it alone. */
  id: string;
  changes: CodeChange[];
  group: string;
  /** What the undo step says (`Move`). */
  label: string;
  /** For a thing from one of the engine's own files: what the engine says of it (`Hooks.write`). */
  write?: Json;
}

/** Scene view tools (doc 05): hand pans, the rest edit the selection. */
export type Tool = "hand" | "move" | "rotate" | "scale" | "rect";
/** Gizmo orientation in 3D: the object's own axes or the world's (X toggles it). */
export type Space = "local" | "world";

/** Where a moment preview plays: a point of the page, or a thing of the list. */
export type MomentAt = { x: number; y: number } | { node: string };

/** Daichi → page. */
export type DaichiMessage =
  | { type: "select"; id: string | null }
  /** Which values of the selected thing Daichi can write where code made it, by key. */
  | { type: "writable"; id: string; keys: string[] }
  /** `snap` is the grid's step in the engine's unit; 0 turns snapping off. */
  | { type: "tool"; tool: Tool; snap?: number; space?: Space }
  | { type: "grid"; show: boolean }
  /** Frame the node in the editor camera (F). */
  | { type: "focus"; id: string }
  /** Add an actor instance at a canvas point (drag from the browser). */
  | { type: "drop"; actor: string; x: number; y: number }
  /** Find the node under a canvas point; the page answers with `select` (Game view "Pick"). */
  | { type: "pick"; x: number; y: number }
  | { type: "patch"; file: string; ops: PatchOp[] }
  /**
   * Content files with new content (`null`: gone). `saved`: on disk, so a file the running game
   * doesn't take needs the page to load again.
   */
  | { type: "reload"; files: Record<string, Json | null>; saved?: boolean }
  /** Whether Daichi draws the outline of everything; else it needs the selected thing's. */
  | { type: "outlines"; all: boolean }
  | { type: "play" }
  | { type: "pause" }
  /** One frame on, while paused. */
  | { type: "step" }
  | { type: "timescale"; scale: number }
  | { type: "state"; layout: string; state: string }
  | { type: "moment"; id: string; at?: MomentAt }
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
  /** Play as a new player from the next page load (Retention, doc 22). */
  | { type: "retention-new-player" }
  /**
   * Set values on every thing a line of code made (doc 25), or on `id` alone: a hand edit made
   * elsewhere, or its undo. The code file is already written.
   */
  | {
      type: "code-set";
      site: string;
      values: Record<string, Json>;
      id?: string;
    }
  /**
   * The user typed values of a thing from one of the engine's own files. The game takes them, and
   * the page answers with the same message, which says how they are written there.
   */
  | ({ type: "code-edit" } & CodeEdit)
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
  | { type: "asset"; files: AssetFile[] };
