import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Clock, FRAME_MS, installClock } from "./clock";

/** A page with frames and timers that only `pass` moves on. */
function fakePage() {
  let time = 1000;
  let ids = 1;
  let frames: FrameRequestCallback[] = [];
  const timers = new Map<number, { run: () => void; due: number }>();
  vi.stubGlobal("performance", { now: () => time });
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("setTimeout", (run: () => void, ms = 0) => {
    timers.set(ids, { run, due: time + ms });
    return ids++;
  });
  vi.stubGlobal("clearTimeout", (id: number) => timers.delete(id));
  vi.stubGlobal("setInterval", () => 0);
  vi.stubGlobal("clearInterval", () => {});
  vi.stubGlobal(
    "Date",
    class extends Date {
      static override now = () => 1_000_000 + time;
    },
  );
  vi.stubGlobal("Event", class {});
  vi.stubGlobal("document", { getAnimations: () => [] });
  return (count: number) => {
    for (let i = 0; i < count; i++) {
      time += FRAME_MS;
      for (const [id, timer] of [...timers])
        if (timer.due <= time && timers.delete(id)) timer.run();
      const now = frames;
      frames = [];
      for (const run of now) run(time);
    }
  };
}

let pass: (frames: number) => void;
let clock: Clock;
beforeEach(() => {
  pass = fakePage();
  clock = installClock();
});
afterEach(() => vi.unstubAllGlobals());

/** A game that notes the time of each of its frames. */
function game() {
  const times: number[] = [];
  const frame = (now: number) => {
    times.push(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return times;
}

describe("the page's clock", () => {
  it("stands still for all of the game, and goes on from where it was", () => {
    const frames = game();
    const rang = vi.fn();
    setTimeout(rang, 100);
    pass(3);
    clock.hold(true);
    const at = [performance.now(), Date.now(), frames.length];
    pass(60);
    expect([performance.now(), Date.now(), frames.length]).toEqual(at);
    expect(rang).not.toHaveBeenCalled();
    clock.hold(false);
    pass(2);
    expect(rang).not.toHaveBeenCalled();
    pass(3);
    expect(rang).toHaveBeenCalledOnce();
    expect(performance.now() - (at[0] as number)).toBeCloseTo(5 * FRAME_MS);
    const steps = frames.slice(1).map((t, i) => t - (frames[i] as number));
    expect(Math.max(...steps)).toBeCloseTo(FRAME_MS);
  });

  it("goes on by one frame: first the timers that are due, in order", async () => {
    clock.hold(true);
    const said: string[] = [];
    setTimeout(() => said.push("late"), 12);
    setTimeout(() => {
      said.push("early");
      setTimeout(() => said.push("made by early"), 2);
    }, 5);
    setTimeout(() => said.push("next frame"), 20);
    requestAnimationFrame(() => said.push("frame"));
    const before = clock.now();
    await clock.step();
    expect(said).toEqual(["early", "made by early", "late", "frame"]);
    expect(clock.now() - before).toBeCloseTo(FRAME_MS);
  });

  it("gets to the frame though a game always sets the next timer", async () => {
    clock.hold(true);
    const loop = vi.fn(() => void setTimeout(loop, 0));
    loop();
    const drawn = vi.fn();
    requestAnimationFrame(drawn);
    await clock.step();
    expect(drawn).toHaveBeenCalledOnce();
    expect(loop.mock.calls.length).toBeLessThan(12);
  });

  it("draws the same moment again", async () => {
    const frames = game();
    pass(2);
    clock.hold(true);
    await clock.step(0);
    expect(frames).toHaveLength(3);
    expect(frames[2]).toBe(clock.now());
  });

  it("runs faster with more frames, and slower with shorter ones", () => {
    const frames = game();
    pass(1);
    const steps = (speed: number) => {
      clock.setSpeed(speed);
      const from = frames.length - 1;
      pass(10);
      return frames.slice(from + 1).map((t, i) => t - (frames[from + i] as number));
    };
    const fast = steps(2);
    expect(fast).toHaveLength(20);
    for (const ms of fast) expect(ms).toBeCloseTo(FRAME_MS);
    const slow = steps(0.5);
    expect(slow).toHaveLength(10);
    for (const ms of slow) expect(ms).toBeCloseTo(FRAME_MS / 2);
  });

  it("goes on after an error in the game", () => {
    const heard = vi.fn();
    vi.stubGlobal("reportError", heard);
    const after = vi.fn();
    const error = new Error("the game's own");
    requestAnimationFrame(() => {
      throw error;
    });
    requestAnimationFrame(after);
    pass(1);
    expect(after).toHaveBeenCalledOnce();
    expect(heard).toHaveBeenCalledWith(error);
  });

  it("gives a timer the same frame wherever the page's time began", async () => {
    clock.hold(true);
    for (let i = 0; i < 50; i++) {
      await clock.step(1.37 * i);
      const rang = vi.fn();
      setTimeout(rang, 500);
      for (let frame = 0; frame < 29; frame++) await clock.step();
      expect(rang).not.toHaveBeenCalled();
      await clock.step();
      expect(rang).toHaveBeenCalledOnce();
    }
  });
});
