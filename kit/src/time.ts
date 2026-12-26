/**
 * The game's time as Daichi's buttons drive it: pause, one frame on, slower and faster. It is the
 * page's (`clock.ts`), so this works in every engine; an engine whose time is its own has hooks for
 * it.
 */
import { clock, sound } from "./head";
import type { Running } from "./running";

/** Most things are done by then without a frame. */
const SOON_MS = 50;

export class GameTime {
  /** The user paused it. */
  private paused = false;
  /** Scene view edits it. */
  private edited = false;
  /** How many Scenarios are on their way: time runs until they are there. */
  private opening = 0;
  /** A clip that must have every frame isn't ready for the next one. */
  private waits = false;
  private times = 1;
  private stopped = false;

  constructor(private readonly running: Running) {
    // A new game object of an engine with its own time starts at its own speed.
    running.onReady(async () => {
      if (this.stopped) await running.ask("pause", true);
      if (this.times !== 1) await running.ask("speed", this.times);
    });
  }

  /** The game stands still: paused, or to be edited. */
  get still(): boolean {
    return (this.paused || this.edited) && this.opening === 0;
  }

  pause(on: boolean): void {
    this.paused = on;
    this.apply();
  }

  /** The game stands still to be edited, from now on. */
  edit(): void {
    this.edited = true;
    this.apply();
  }

  wait(on: boolean): void {
    this.waits = on;
    this.apply();
  }

  /** Lets time run until `there` has settled. */
  async runUntil<T>(there: () => Promise<T>): Promise<T> {
    this.opening++;
    this.apply();
    try {
      return await there();
    } finally {
      this.opening--;
      this.apply();
    }
  }

  async step(): Promise<void> {
    if (!this.still) return;
    if (this.running.hooks.step) await this.running.ask("step");
    else await clock.step();
  }

  speed(times: number): void {
    this.times = times;
    if (this.running.hooks.speed) void this.running.ask("speed", times);
    else clock.setSpeed(times);
  }

  /** Draws this same moment again, after an edit. While time runs, the next frame does. */
  async draw(): Promise<void> {
    if (!clock.held && !this.stopped) return;
    if (this.running.hooks.draw) await this.running.ask("draw");
    else await clock.step(0);
  }

  /**
   * Waits for something the game does, also while it stands still: an engine may do it only in a
   * frame, so it gets some in which no time passes.
   */
  async untilDone<T>(work: Promise<T>): Promise<T> {
    let done = false;
    const end = work.finally(() => {
      done = true;
    });
    while (!done) {
      await Promise.race([end, new Promise<void>((next) => clock.real.setTimeout(next, SOON_MS))]);
      if (!done) await this.draw();
    }
    return end;
  }

  private apply(): void {
    if (this.running.hooks.pause) {
      if (this.stopped !== this.still) void this.running.ask("pause", this.still);
    } else {
      clock.hold(this.still || this.waits);
      // An engine that can't draw a moment again gets a frame for it (`draw`): what passed since the
      // last frame goes into one now, so those after it are all the same.
      if (this.still && !this.stopped && !this.running.hooks.draw) void clock.step(0);
    }
    sound.hold(this.still);
    this.stopped = this.still;
  }
}
