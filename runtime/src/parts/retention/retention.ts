/**
 * How far new players get. The game marks it: `step("first-win")` when a player gets somewhere for
 * the first time, `level("forest-1").start()`, `.fail()`, `.done()` around each try. Play time
 * counts by itself. Marks are recorded in dev and in a playtest build only; the game that players
 * get records nothing.
 */
import type { SplitTest } from "./splitTests";
import { variantFor } from "./splitTests";

/** One thing that happened. */
export interface RetentionEvent {
  /** Unix ms. */
  t: number;
  type: "session" | "play" | "step" | "level" | "error" | "long-frame";
  session: string;
  /** Pure play time of this session so far, in ms. */
  playMs: number;
  id?: string;
  outcome?: "start" | "fail" | "done";
  message?: string;
  ms?: number;
  /** Presets in use when the session started (`{ difficulty: "easy" }`). */
  presets?: Record<string, string>;
  /** Split-test variants this player is in (`{ "jump-height": "floaty" }`). */
  variants?: Record<string, string>;
}

/** What happened, before the time and the session are added. */
export type RetentionNote = Omit<RetentionEvent, "t" | "session" | "playMs">;

export interface LevelMarks {
  start(): void;
  fail(): void;
  done(): void;
}

/** The game's tunable numbers, for split tests: its `content`. */
export interface Presets {
  /** Uses a preset of `<config>.tuning.json`. */
  preset(config: string, name: string): boolean;
  /** The presets in use, by tuning file. */
  presets(): Record<string, string>;
}

/** Hears what happens, for the player it happened to. */
export type RetentionSink = (player: string, events: RetentionEvent[]) => void;

/** Where the player's id and steps are kept between visits. */
export type PlayerStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PLAYER_KEY = "retention.player";
const STEPS_KEY = "retention.steps";

/** Browsers that forbid storage (private windows, some embeds) get one for this visit. */
function playerStore(): PlayerStore {
  try {
    const store = window.localStorage;
    store.getItem(PLAYER_KEY);
    return store;
  } catch {
    const kept = new Map<string, string>();
    return {
      getItem: (k) => kept.get(k) ?? null,
      setItem: (k, v) => void kept.set(k, v),
      removeItem: (k) => void kept.delete(k),
    };
  }
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface RetentionOptions {
  /** Whether marks are recorded. */
  record: boolean;
  /** The split tests that are running. */
  tests?: SplitTest[];
  store?: PlayerStore;
  /** Unix ms. */
  now?: () => number;
  /** Ms on a clock that never jumps. */
  clock?: () => number;
}

export class Retention {
  /** This visit. */
  readonly session = randomId();
  /** The variant this player got of each running split test, by the test's id. */
  readonly variants: Record<string, string> = {};
  private readonly store: PlayerStore;
  private readonly now: () => number;
  private readonly clock: () => number;
  private content: Presets | undefined;
  private player = "";
  private reached = new Set<string>();
  private sinks = new Set<RetentionSink>();
  /** What happened before anyone listened. */
  private waiting: RetentionEvent[] = [];
  private started = false;
  /** Play time before the stretch that is running. */
  private playedMs = 0;
  /** `clock()` when play last went on; `undefined` while it's paused. */
  private since: number | undefined;
  private holds = 0;
  private hidden = false;

  constructor(private readonly options: RetentionOptions) {
    this.store = options.store ?? playerStore();
    this.now = options.now ?? Date.now;
    this.clock = options.clock ?? (() => performance.now());
    this.loadPlayer();
  }

  private loadPlayer(): void {
    this.player = this.store.getItem(PLAYER_KEY) ?? randomId();
    this.keep(PLAYER_KEY, this.player);
    this.reached = new Set((this.store.getItem(STEPS_KEY) ?? "").split("\n").filter(Boolean));
  }

  /** Storage that is full keeps nothing: the player is a new one next time. */
  private keep(key: string, value: string): void {
    try {
      this.store.setItem(key, value);
    } catch {}
  }

  /** This browser's player: a random id, nothing about the person. */
  get playerId(): string {
    return this.player;
  }

  /** The player got here for the first time; later calls do nothing. */
  step(id: string): void {
    if (!this.options.record || this.reached.has(id)) return;
    this.reached.add(id);
    this.keep(STEPS_KEY, [...this.reached].join("\n"));
    this.note({ type: "step", id });
  }

  /** `level("forest-1").start()` on every try, then `.fail()` or `.done()` when it ends. */
  level(id: string): LevelMarks {
    const mark = (outcome: "start" | "fail" | "done") => () =>
      this.note({ type: "level", id, outcome });
    return { start: mark("start"), fail: mark("fail"), done: mark("done") };
  }

  /** Stops play time while an ad or a loading screen shows: `hold(true)` … `hold(false)`. */
  hold(on: boolean): void {
    this.holds = Math.max(0, this.holds + (on ? 1 : -1));
    this.sync();
  }

  /**
   * Gives this player their variant of each running split test: always the same one, as a preset
   * of the test's tuning file. Call it once, before the game reads its numbers.
   */
  splitTests(content: Presets): void {
    this.content = content;
    for (const test of this.options.tests ?? []) {
      const variant = variantFor(this.player, test);
      this.variants[test.id] = variant;
      if (variant !== "base") content.preset(test.config, variant);
    }
  }

  /** Play time of this visit so far, in ms: not while the tab is hidden or play is on hold. */
  playMs(): number {
    const running = this.since === undefined ? 0 : this.clock() - this.since;
    return Math.round(this.playedMs + running);
  }

  /** The tab was hidden or shown. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.sync();
  }

  /** Forgets this browser's player: a new one starts from here. */
  newPlayer(): void {
    this.store.removeItem(PLAYER_KEY);
    this.store.removeItem(STEPS_KEY);
    this.loadPlayer();
  }

  /** Hears what happens from now on, and first what already has. */
  onEvents(sink: RetentionSink): () => void {
    this.sinks.add(sink);
    if (this.waiting.length > 0) sink(this.player, this.waiting.splice(0));
    return () => this.sinks.delete(sink);
  }

  /** Records what happened; the first note starts the session. */
  note(what: RetentionNote): void {
    if (!this.options.record) return;
    if (!this.started) {
      this.started = true;
      this.sync();
      const presets = this.content?.presets() ?? {};
      this.emit({
        type: "session",
        ...(Object.keys(presets).length > 0 ? { presets } : {}),
        ...(Object.keys(this.variants).length > 0 ? { variants: { ...this.variants } } : {}),
      });
    }
    this.emit(what);
  }

  private sync(): void {
    const running = this.started && this.holds === 0 && !this.hidden;
    if (running && this.since === undefined) this.since = this.clock();
    if (!running && this.since !== undefined) {
      this.playedMs += this.clock() - this.since;
      this.since = undefined;
    }
  }

  private emit(what: RetentionNote): void {
    const event = { ...what, t: this.now(), session: this.session, playMs: this.playMs() };
    if (this.sinks.size === 0 && this.waiting.length < 1000) this.waiting.push(event);
    for (const sink of this.sinks) sink(this.player, [event]);
  }
}
