/**
 * Opens Scenarios, however one is asked for: by the page's address, by a pick in Play, or by a take
 * that is played again. Time runs until it is there; a game that stood still stands still again.
 */
import type { Editing } from "./editing";
import { clock } from "./head";
import type { Link } from "./link";
import type { Look } from "./look";
import type { DaichiPage } from "./page";
import type { Running } from "./running";
import type { Inputs, Scenarios } from "./scenarios";
import { picture, TILE } from "./shot";
import { Recorder, replay, seedMath, type Take } from "./take";
import type { GameTime } from "./time";

/** Longest a Scenario may take: more than its own waits, which say better what they waited for. */
const LONGEST_MS = 40_000;
/** Longest it may take in the running game before a fresh page is tried. */
const SWITCH_MS = 8000;
/** Longest wait for what it shows to finish coming in, and the wait where the engine can't say. */
const SETTLE_MS = 4000;
const UNSEEN_MS = 600;
/** Frames in a row with nothing moving. */
const STILL_FRAMES = 3;

const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

export class Opener {
  private readonly recorder: Recorder;
  private unseed: (() => void) | undefined;
  private seed = 0;
  private stopReplay: (() => void) | undefined;
  /** Counts what was asked for: only the newest goes on. */
  private turn = 0;
  /** Lets go of the one that is on its way: another was asked for. */
  private leave: () => void = () => {};

  constructor(
    private readonly link: Link,
    private readonly page: DaichiPage,
    private readonly running: Running,
    private readonly time: GameTime,
    private readonly scenarios: Scenarios,
    private readonly look: Look,
    private readonly editing: Editing,
  ) {
    this.recorder = new Recorder((n) => {
      this.unseed?.();
      this.unseed = seedMath(n);
      this.seed = n;
      running.hooks.seed?.(n);
    });
    this.recorder.start(null);
    running.onReady(() => running.ask("seed", this.seed));
    link.on("take", () => link.send({ type: "take", take: this.recorder.current() }));
  }

  /**
   * The Scenario in the page's address. Without one the game just plays, or, for Scene view, stands
   * still as soon as it shows something.
   */
  async address(): Promise<void> {
    const { scenario, inputs, edit } = this.page.mode;
    if (!scenario && !edit) return;
    const there = await this.open(scenario, inputs, LONGEST_MS);
    if (!there || !edit) return;
    this.look.edited = scenario ?? "";
    this.editing.begin();
  }

  /**
   * A pick opens in the running game. Where the game is now may not let that happen, so when it
   * fails here the page loads again on it, and says how it went. The page's address says what was
   * picked: whatever loads the page again comes back here.
   */
  async pick(id: string, inputs: Inputs | undefined): Promise<void> {
    const url = new URL(location.href);
    url.searchParams.set("scenario", id);
    if (inputs) url.searchParams.set("inputs", JSON.stringify(inputs));
    else url.searchParams.delete("inputs");
    history.replaceState(null, "", url);
    await this.open(id, inputs, SWITCH_MS, () => location.reload());
  }

  /** Plays a take again: its Scenario, its random numbers, and what the player did in it. */
  async play(take: Take): Promise<void> {
    await this.running.up;
    this.start(take.scenario, take.seed);
    if (take.scenario) void this.run(take.scenario, undefined, LONGEST_MS);
    this.stopReplay = replay(take);
  }

  /** From here on what the player does belongs to `scenario`. */
  private start(scenario: string | null, seed?: number): void {
    this.stopReplay?.();
    this.stopReplay = undefined;
    this.recorder.start(scenario, seed);
  }

  /**
   * Whether it is there; without an `id`, the game's own start. `instead` runs when it isn't, and
   * nobody asked for another since.
   */
  private async open(
    id: string | undefined,
    inputs: Inputs | undefined,
    longest: number,
    instead?: () => void,
  ): Promise<boolean> {
    const turn = ++this.turn;
    this.leave();
    const left = new Promise<false>((done) => {
      this.leave = () => done(false);
    });
    this.start(id ?? null);
    const there = async () => {
      const reason = await this.run(id, inputs, longest);
      if (turn !== this.turn) return false;
      if (reason !== undefined && instead && id && this.scenarios.has(id)) {
        instead();
        return false;
      }
      this.link.send({
        type: "scenario-done",
        id: id ?? "",
        ok: reason === undefined,
        ...(reason === undefined ? {} : { reason }),
      });
      if (reason !== undefined) return false;
      await this.settle();
      if (turn !== this.turn) return false;
      const png = id && (await picture(this.running, TILE));
      if (png) this.link.send({ type: "scenario-shot", id, png });
      return turn === this.turn;
    };
    return this.time.runUntil(() => Promise.race([there(), left]));
  }

  /** Runs it; what comes back is why it isn't there. */
  private async run(
    id: string | undefined,
    inputs: Inputs | undefined,
    longest: number,
  ): Promise<string | undefined> {
    let late: number | undefined;
    let over = false;
    let what = "the game didn't start";
    const tooLong = new Promise<never>((_, fail) => {
      late = clock.real.setTimeout(
        () => fail(new Error(`${what} within ${longest / 1000} s`)),
        longest,
      );
    });
    const run = async () => {
      await this.running.up;
      what = id ? "it wasn't there" : "nothing was in the game";
      if (id) await this.scenarios.run(id, inputs);
      else await this.something(() => over);
    };
    try {
      await Promise.race([run(), tooLong]);
      return undefined;
    } catch (error) {
      console.error(`[daichi] ${id ? `scenario "${id}"` : "the game's start"} failed`, error);
      return error instanceof Error ? error.message : String(error);
    } finally {
      over = true;
      clock.real.clearTimeout(late);
    }
  }

  /** Waits until the game shows something, where the engine can say what is in it. */
  private async something(over: () => boolean): Promise<void> {
    while (this.running.hooks.tree && this.look.things.length === 0 && !over()) {
      await frame();
      await this.look.now();
    }
  }

  /** Waits until what it shows has finished coming in: a screen still sliding in would stop halfway. */
  private async settle(): Promise<void> {
    const start = performance.now();
    const passed = () => performance.now() - start;
    if (!this.running.hooks.busy) {
      while (passed() < UNSEEN_MS) await frame();
      return;
    }
    for (let still = 0; still < STILL_FRAMES && passed() < SETTLE_MS; ) {
      await frame();
      still = (await this.running.ask("busy")) ? 0 : still + 1;
    }
  }
}
