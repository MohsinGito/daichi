/**
 * The parts of the game's own content loader that the running page has (`retention`, `economy`,
 * `sound`), for Daichi's dev link. Each says so as it loads; this listens from before the game's
 * code runs.
 */
import { BUILT_EVENT, type Built } from "@daichi/runtime/content/dev";
import type { Economy } from "@daichi/runtime/parts/economy/economy";
import type { Retention } from "@daichi/runtime/parts/retention/retention";
import type { SoundPlayer } from "@daichi/runtime/parts/sound/sound";

interface Parts {
  retention: Retention;
  economy: Economy;
  sound: SoundPlayer;
}

const parts = new Map<string, unknown>();
const waiting = new Map<string, ((part: never) => void)[]>();

if (typeof window !== "undefined")
  window.addEventListener(BUILT_EVENT, (e) => {
    const { kind, id, object } = (e as CustomEvent<Built>).detail;
    if (kind !== "part") return;
    parts.set(id, object);
    for (const fn of waiting.get(id) ?? []) fn(object as never);
    waiting.delete(id);
  });

/**
 * Calls `fn` with a part, now or once the game has loaded it. What this returns ends that: it stops
 * the wait, or calls what `fn` returned.
 */
export function onPart<K extends keyof Parts>(
  id: K,
  // biome-ignore lint/suspicious/noConfusingVoidType: `fn` may have nothing to end.
  fn: (part: Parts[K]) => (() => void) | void,
): () => void {
  let ended = false;
  let end: ReturnType<typeof fn>;
  const run = (part: Parts[K]) => {
    if (!ended) end = fn(part);
  };
  const part = parts.get(id);
  if (part) run(part as Parts[K]);
  else waiting.set(id, [...(waiting.get(id) ?? []), run as (part: never) => void]);
  return () => {
    ended = true;
    end?.();
  };
}

/** Plays a sound event with the game's own sound part, when the page has one. */
export function playPartSound(id: string): void {
  (parts.get("sound") as SoundPlayer | undefined)?.play(id);
}
