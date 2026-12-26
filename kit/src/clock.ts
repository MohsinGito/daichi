/**
 * The page's time, held for Daichi (dev only). Everything a game counts time with goes through it:
 * animation frames, timers, `performance.now`, `Date`, the times of events, CSS and Web Animations.
 * So any game, whatever its engine, can stand still, go on by one frame, or run slower or faster,
 * and knows nothing of it.
 *
 * It must be in the page before any library, since many keep these functions for themselves
 * (`head.ts`). Daichi's own code in the page asks `real` for the page's own functions: its timers go
 * on while the game stands still.
 *
 * What it can't hold: Web Workers, which have their own clock.
 */

/** The page's own functions, as they were before the clock took their place. */
export interface RealTime {
  requestAnimationFrame(run: FrameRequestCallback): number;
  cancelAnimationFrame(id: number): void;
  setTimeout(run: () => void, ms?: number): number;
  clearTimeout(id: number | undefined): void;
  setInterval(run: () => void, ms?: number): number;
  clearInterval(id: number | undefined): void;
  /** `performance.now()` */
  now(): number;
}

export interface Clock {
  readonly real: RealTime;
  /** The game's time now, in ms: what `performance.now()` gives the game. */
  now(): number;
  readonly held: boolean;
  /** How fast the game's time runs: 1 is normal. */
  readonly speed: number;
  /** Time stands still, or goes on from where it was. */
  hold(on: boolean): void;
  setSpeed(speed: number): void;
  /**
   * While held: the timers due in the next `ms` run, in order, then one frame. With 0 ms the game
   * draws the same moment again. Settles once the frame is drawn, with the time then.
   */
  step(ms?: number): Promise<number>;
  /** Calls `run` right after each frame of the game, while its picture can still be read. */
  after(run: () => void): () => void;
}

/** One frame of a game, in ms. */
export const FRAME_MS = 1000 / 60;
/** What browsers make of a shorter interval, and of a shorter timer set by a timer set by a timer… */
const SHORTEST_MS = 4;
/** Frames of 16.67 ms don't add up to a round number: a timer this close (ms) to one is due in it. */
const ROUNDING_MS = 0.001;
/** How many timers deep that begins. */
const DEEP = 5;

interface Timer {
  run: () => void;
  /** When it is due, on the game's time. */
  due: number;
  /** An interval's length. */
  every?: number;
  /** How many timers led to this one, each set by the one before. */
  depth: number;
  /** The page's own timer that waits for it. */
  waits?: number;
}

export function installClock(): Clock {
  const page = globalThis as unknown as Window & typeof globalThis;
  const real: RealTime = {
    requestAnimationFrame: page.requestAnimationFrame.bind(page),
    cancelAnimationFrame: page.cancelAnimationFrame.bind(page),
    setTimeout: page.setTimeout.bind(page) as RealTime["setTimeout"],
    clearTimeout: page.clearTimeout.bind(page),
    setInterval: page.setInterval.bind(page) as RealTime["setInterval"],
    clearInterval: page.clearInterval.bind(page),
    now: performance.now.bind(performance),
  };

  // The game's time is `base` plus what has passed since `since` on the page's, times the speed.
  let held = false;
  let speed = 1;
  let since = real.now();
  let base = since;
  /** The game's time at a moment of the page's. */
  const at = (time: number) => (held ? base : base + Math.max(0, time - since) * speed);
  /** Set while several frames of the game run in one of the page's: each has its own time. */
  let within: number | undefined;
  const now = () => within ?? at(real.now());
  /** From here on time runs another way. */
  const change = (make: () => void) => {
    base = now();
    since = real.now();
    make();
  };
  /** An error in the game's code: said as the page would say it, and the rest goes on. */
  const guarded = (run: () => void) => {
    try {
      run();
    } catch (error) {
      reportError(error);
    }
  };

  // --- clocks to read ---
  performance.now = now;
  const RealDate = Date;
  const today = RealDate.now() - since;
  const dateNow = () => Math.floor(today + now());
  const GameDate = function (this: unknown, ...args: unknown[]) {
    if (!new.target) return new RealDate(dateNow()).toString();
    return Reflect.construct(RealDate, args.length > 0 ? args : [dateNow()], new.target);
  } as unknown as DateConstructor;
  Object.setPrototypeOf(GameDate, RealDate);
  Object.defineProperty(GameDate, "prototype", { value: RealDate.prototype });
  RealDate.prototype.constructor = GameDate;
  GameDate.now = dateNow;
  page.Date = GameDate;
  // Engines compare an event's time with the frame's.
  const stamp = Object.getOwnPropertyDescriptor(Event.prototype, "timeStamp")?.get;
  if (stamp)
    Object.defineProperty(Event.prototype, "timeStamp", {
      configurable: true,
      enumerable: true,
      get(this: Event) {
        return at(stamp.call(this) as number);
      },
    });

  // --- timers ---
  const timers = new Map<number, Timer>();
  // Far above the page's own numbers, so one made before this clock can still be cleared.
  let ids = 1e9;
  /** Of the timer that runs now. */
  let depth = 0;
  const wait = (id: number, timer: Timer) => {
    if (held) return;
    const ms = Math.ceil(Math.max(0, timer.due - now()) / speed);
    timer.waits = real.setTimeout(() => fire(id), ms);
  };
  const fire = (id: number) => {
    const timer = timers.get(id);
    if (!timer) return;
    if (timer.every === undefined) timers.delete(id);
    else {
      timer.due = Math.max(timer.due + timer.every, now());
      wait(id, timer);
    }
    ({ depth } = timer);
    guarded(timer.run);
    depth = 0;
  };
  const inOrder = () => [...timers].sort(([a, x], [b, y]) => x.due - y.due || a - b);
  const waitAgain = () => {
    for (const [id, timer] of inOrder()) {
      real.clearTimeout(timer.waits);
      wait(id, timer);
    }
  };
  const add = (code: TimerHandler, ms: unknown, args: unknown[], repeats: boolean) => {
    const id = ids++;
    // Without a shortest length, a loop of timers of 0 ms would never let a frame come.
    const length = Math.max(depth < DEEP ? 0 : SHORTEST_MS, Number(ms) || 0);
    const run =
      typeof code === "function" ? () => code(...args) : (new Function(code) as () => void);
    const timer: Timer = { run, due: now() + length, depth: depth + 1 };
    if (repeats) timer.every = Math.max(length, SHORTEST_MS);
    timers.set(id, timer);
    wait(id, timer);
    return id;
  };
  const clear = (id: number | undefined) => {
    const timer = id === undefined ? undefined : timers.get(id);
    real.clearTimeout(timer ? timer.waits : id);
    if (id !== undefined) timers.delete(id);
  };
  Object.assign(page, {
    setTimeout: (code: TimerHandler, ms?: number, ...args: unknown[]) => add(code, ms, args, false),
    setInterval: (code: TimerHandler, ms?: number, ...args: unknown[]) => add(code, ms, args, true),
    clearTimeout: clear,
    clearInterval: clear,
  });

  // --- frames: all of the game's run in one of the page's, so "right after them" is known ---
  let asked = new Map<number, FrameRequestCallback>();
  let running: typeof asked | undefined;
  const watchers = new Set<() => void>();
  page.requestAnimationFrame = (run) => {
    const id = ids++;
    asked.set(id, run);
    return id;
  };
  page.cancelAnimationFrame = (id) => {
    asked.delete(id);
    // One frame may cancel another of the same moment.
    running?.delete(id);
  };
  const draw = (time: number) => {
    if (asked.size === 0) return;
    running = asked;
    asked = new Map();
    for (const run of running.values()) guarded(() => run(time));
    running = undefined;
    for (const run of [...watchers]) guarded(run);
  };
  let last = base;
  const loop = (time: number) => {
    real.requestAnimationFrame(loop);
    if (held || speed !== 1) paceMotion();
    if (held) return;
    // Faster than normal: more frames, not longer ones, so what moves by frames moves the same.
    const to = Math.max(last, at(time));
    const frames = Math.ceil(speed);
    const from = last;
    for (let i = 1; i <= frames && !held; i++) {
      last = from + ((to - from) * i) / frames;
      if (frames > 1) within = last;
      draw(last);
      within = undefined;
    }
  };
  real.requestAnimationFrame(loop);

  // --- CSS and Web Animations: the browser runs these by itself ---
  /** How fast each would run by itself, once it was made to run at the game's speed. */
  const rates = new WeakMap<Animation, number>();
  const stopped = new Set<Animation>();
  const paceMotion = () => {
    for (const motion of document.getAnimations()) {
      const rate = rates.get(motion) ?? motion.playbackRate;
      if (motion.playbackRate !== rate * speed) {
        rates.set(motion, rate);
        motion.updatePlaybackRate(rate * speed);
      }
      if (held && motion.playState === "running") {
        motion.pause();
        stopped.add(motion);
      }
    }
  };
  const moveMotion = (ms: number) => {
    paceMotion();
    for (const motion of stopped) {
      const time = Number(motion.currentTime) + ms * (rates.get(motion) ?? motion.playbackRate);
      const end = Number(motion.effect?.getComputedTiming().endTime ?? Number.POSITIVE_INFINITY);
      if (time < end) motion.currentTime = time;
      else {
        stopped.delete(motion);
        motion.finish();
      }
    }
  };

  // --- what Daichi does with it ---
  /** Lets promises and messages of the page run between two timers, as they would. */
  const channel = new MessageChannel();
  const breaths: (() => void)[] = [];
  channel.port1.onmessage = () => breaths.shift()?.();
  const breathe = () =>
    new Promise<void>((done) => {
      breaths.push(done);
      channel.port2.postMessage(0);
    });
  const move = async (ms: number) => {
    const end = base + ms;
    while (held && ms > 0) {
      const [next] = inOrder();
      if (!next || next[1].due > end + ROUNDING_MS) break;
      base = Math.min(end, Math.max(base, next[1].due));
      fire(next[0]);
      await breathe();
    }
    if (!held) return now();
    base = end;
    moveMotion(ms);
    draw(end);
    last = end;
    await breathe();
    return end;
  };
  let moves: Promise<number> = Promise.resolve(0);

  return {
    real,
    now,
    get held() {
      return held;
    },
    get speed() {
      return speed;
    },
    hold(on) {
      if (on === held) return;
      change(() => {
        held = on;
      });
      if (on) for (const timer of timers.values()) real.clearTimeout(timer.waits);
      else {
        waitAgain();
        for (const motion of stopped) motion.play();
        stopped.clear();
      }
    },
    setSpeed(to) {
      change(() => {
        speed = Math.max(0.01, to);
      });
      waitAgain();
      paceMotion();
    },
    step(ms = FRAME_MS) {
      moves = moves.then(() => move(ms));
      return moves;
    },
    after(run) {
      watchers.add(run);
      return () => watchers.delete(run);
    },
  };
}
