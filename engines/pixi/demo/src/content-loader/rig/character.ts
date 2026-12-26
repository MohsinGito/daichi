// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * One of a game's 2D characters as an object of its engine: everything but the drawing, the same in
 * every engine. `character(Container)` is the engine's own class with a character's moves, outfits
 * and beats on top. What is left for the engine: `show` draws triangles, `tell` sends one of its
 * events, and whatever makes time pass calls `advance`.
 *
 * ```ts
 * class RigSprite extends character2d(Container) {
 *   constructor(id: string, file: ShippedRig) {
 *     super();
 *     this.become(id, file);
 *   }
 *   protected show(runs: readonly Run[]) { … }
 *   protected tell(event: string, what: object) { this.emit(event, what); }
 *   toRig(x: number, y: number) { … }
 *   toScene(x: number, y: number) { … }
 * }
 * ```
 */
import { beat } from "../content/beats";
import { type DrawCommand, drawBounds } from "./draw";
import { type BeatEvent, type LivePlayOptions, LiveRig } from "./live";
import { type Run, Runs } from "./runs";
import type { ShippedRig } from "./shipped";

/** The event for a `signal` beat, for the game's own rules: `{ signal, character, move, data? }`. */
export const RIG_SIGNAL = "daichi:signal";
/** The event for every beat: a `BeatEvent`, and `character`. */
export const RIG_BEAT = "daichi:beat";

/** A class of an engine: what it takes is the engine's to say. */
// biome-ignore lint/suspicious/noExplicitAny: TypeScript only builds on a class that takes this.
type Shown = abstract new (...args: any[]) => object;

export interface Place {
  x: number;
  y: number;
}

export function character<Base extends Shown>(Base: Base) {
  abstract class Character extends Base {
    /** Its id: the name of its rig file. */
    character!: string;
    /** The rig itself: its points, hit boxes and what else a game asks of it. */
    live!: LiveRig;
    /** How fast it moves: 1 is as it was made. */
    timeScale = 1;
    private isPaused = false;
    private runs!: Runs;
    private drawn: readonly DrawCommand[] = [];

    /** Makes it this character. Once, before anything else. */
    protected become(id: string, file: ShippedRig): void {
      this.character = id;
      this.live = new LiveRig(file);
      this.runs = new Runs();
      this.live.onBeat((e) => this.beat(e));
    }

    /** Draws it: the picture is `pictureOf(this.live.file)`. */
    protected abstract show(runs: readonly Run[]): void;

    /** Sends an event of the engine, for the game to listen to. */
    protected abstract tell(event: string, what: object): void;

    /** Where its moments and sounds are played: itself, or what the game knows it by. */
    protected get stand(): object {
      return this;
    }

    /** Plays a move by name (crossfades 0.1 s). False when the rig has no such move. */
    play(name: string, options: LivePlayOptions = {}): boolean {
      return this.live.play(name, options);
    }

    /** Plays a move after the current one ends (back to `idle` after an attack). */
    queue(name: string, options: LivePlayOptions = {}): this {
      this.live.queue(name, options);
      return this;
    }

    /** Wears outfits over the base. */
    wear(outfits: string[]): this {
      this.live.wear(outfits);
      return this;
    }

    /** After a teleport: dangles restart from the pose instead of swinging there. */
    reset(): this {
      this.live.reset();
      return this;
    }

    /** The move playing on a track, with its time. */
    current(track = 0): ReturnType<LiveRig["player"]["current"]> {
      return this.live.player.current(track);
    }

    pause(paused = true): this {
      this.isPaused = paused;
      return this;
    }

    /** The box of what is drawn now, in the pixels of its art: y up, the feet at 0, 0. */
    box(): Place & { width: number; height: number } {
      const { height } = this.live;
      return drawBounds([...this.drawn]) ?? { x: -0.4 * height, y: 0, width: 0.8 * height, height };
    }

    /** Moves on by `seconds` and draws what it looks like then. */
    advance(seconds: number): void {
      this.drawn = this.live.update(this.isPaused ? 0 : Math.min(0.1, seconds * this.timeScale));
      this.show(this.runs.of(this.drawn));
    }

    private beat(e: BeatEvent): void {
      const { character } = this;
      this.tell(RIG_BEAT, { ...e, character });
      if (e.kind === "moment") beat({ moment: e.value, at: this.stand });
      else if (e.kind === "sound") beat({ sound: e.value, at: this.stand });
      else if (e.kind === "signal")
        this.tell(RIG_SIGNAL, {
          signal: e.value,
          character,
          move: e.move,
          ...(e.data !== undefined && { data: e.data }),
        });
    }
  }
  return Character;
}

/** The same in a flat scene, where a point is an `x` and a `y`: it can be aimed, and hit. */
export function character2d<Base extends Shown>(Base: Base) {
  abstract class Character2d extends character(Base) {
    /** A point of the scene in the pixels of its art: y up, the feet at 0, 0. */
    abstract toRig(x: number, y: number): Place;

    /** A point of its art in the scene. */
    abstract toScene(x: number, y: number): Place;

    /** Points a handle at a point of the scene (a gun at the pointer) until `release`. */
    aim(handle: string, x: number, y: number, mix = 1): boolean {
      const p = this.toRig(x, y);
      return this.live.aim(handle, p.x, p.y, mix);
    }

    release(handle?: string): this {
      this.live.release(handle);
      return this;
    }

    /** Names of its hit boxes that hold a point of the scene. */
    hitsAt(x: number, y: number): string[] {
      const p = this.toRig(x, y);
      return this.live.hitsAt(p.x, p.y);
    }

    /** Where a point of it (a muzzle, a hand) is in the scene now, or null. */
    point(name: string): Place | null {
      const p = this.live.point(name);
      return p ? this.toScene(p.x, p.y) : null;
    }
  }
  return Character2d;
}
