/** Frames a second and the time of each, once a second while the game runs. */
import { clock } from "./head";
import type { Link } from "./link";
import { attempt, type Running } from "./running";
import type { GameTime } from "./time";

const EVERY_MS = 1000;

export function reportPerf(link: Link, running: Running, time: GameTime): void {
  let frames = 0;
  /** The game ran in the second before: the one it starts in isn't a whole one. */
  let ran = false;
  clock.after(() => frames++);
  clock.real.setInterval(() => {
    const drawn = frames;
    const whole = ran;
    frames = 0;
    ran = !time.still && drawn > 0;
    if (!ran || !whole) return;
    // Chrome says how much memory the page's JavaScript has.
    const { memory } = performance as { memory?: { usedJSHeapSize: number } };
    const calls = attempt("numbers", () => running.hooks.numbers?.().draws);
    link.send({
      type: "perf",
      fps: Math.round((drawn * 1000) / EVERY_MS),
      ms: Math.round((EVERY_MS / drawn) * 10) / 10,
      ...(calls === undefined ? {} : { draws: calls }),
      ...(memory ? { mem: Math.round(memory.usedJSHeapSize / 1e6) } : {}),
    });
  }, EVERY_MS);
}
