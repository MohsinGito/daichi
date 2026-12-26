// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * The clock. Three has no scene clock, so this keeps one: feel tweens, hitstop and slowmo,
 * particles and trails run on it.
 *
 * It ticks itself on `requestAnimationFrame` until the game calls the loader's `update(dt)`; from
 * then on the game's frame drives it. `update` returns the game-time delta (0 in hitstop,
 * smaller in slowmo), so a game that steps its own simulation with it gets the same feel.
 */
import type { Ease } from "./util";

export interface TweenSpec {
  /** Milliseconds. */
  duration: number;
  ease?: Ease;
  /** Called every tick with eased progress 0..1. */
  update?: (k: number) => void;
  done?: () => void;
  /** Runs on real time: unaffected by hitstop and slowmo (screen flashes, delays). */
  real?: boolean;
}

interface Tween extends TweenSpec {
  elapsed: number;
  cancelled: boolean;
}

export type TickListener = (dt: number, raw: number) => void;

const MAX_DT = 0.1;

export class Loop {
  /** Game time in seconds. */
  time = 0;
  /** Who ticks the clock: itself on `requestAnimationFrame`, or the game's `update`. */
  driver: "auto" | "game" = "auto";
  private tweens: Tween[] = [];
  private slows: { scale: number; left: number }[] = [];
  private listeners = new Set<TickListener>();
  private running = false;
  private last = 0;

  /** Starts the self-driven rAF loop (browser only). */
  start(): void {
    if (this.running || typeof requestAnimationFrame === "undefined") return;
    this.running = true;
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const raw = this.last ? (now - this.last) / 1000 : 0;
      this.last = now;
      if (this.driver !== "game") this.tick(raw);
    };
    requestAnimationFrame(frame);
  }

  /** The scale game time runs at now: the strongest hitstop or slowmo's. */
  private get scale(): number {
    return Math.min(1, ...this.slows.map((slow) => slow.scale));
  }

  /** Advances by `raw` real seconds; returns the game-time delta. */
  tick(raw: number): number {
    const r = Math.min(Math.max(raw, 0), MAX_DT);
    const dt = r * this.scale;
    for (const s of this.slows) s.left -= r * 1000;
    this.slows = this.slows.filter((s) => s.left > 0);
    this.time += dt;
    const list = this.tweens;
    for (const t of list) {
      if (t.cancelled) continue;
      t.elapsed += (t.real ? r : dt) * 1000;
      const k = t.duration > 0 ? Math.min(1, t.elapsed / t.duration) : 1;
      t.update?.(t.ease ? t.ease(k) : k);
      if (k >= 1) {
        t.cancelled = true;
        t.done?.();
      }
    }
    this.tweens = this.tweens.filter((t) => !t.cancelled);
    for (const l of this.listeners) l(dt, r);
    return dt;
  }

  /** Runs a tween; returns a function that cancels it (without calling `done`). */
  tween(spec: TweenSpec): () => void {
    const t: Tween = { ...spec, elapsed: 0, cancelled: false };
    this.tweens.push(t);
    return () => {
      t.cancelled = true;
    };
  }

  /** Calls `fn` after `ms` (real time by default, like the Phaser player's timers). */
  after(ms: number, fn: () => void, real = true): () => void {
    return this.tween({ duration: ms, done: fn, real });
  }

  /** Slows game time to `scale` for `ms` of real time (hitstop ≈ 0, slowmo 0.3). */
  slow(scale: number, ms: number): void {
    this.slows.push({ scale: Math.max(0, scale), left: ms });
  }

  onTick(fn: TickListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
