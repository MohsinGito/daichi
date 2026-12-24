/**
 * Records a player: what they marked (`retention.ts`), errors, long frames, and the last 30
 * seconds before they left without getting further. Only for the people who make the game: in dev
 * and in a playtest build. The game that players get doesn't contain this file.
 */
import type { Retention, RetentionEvent } from "./retention";
import type { QuitStrip } from "./strip";
import { STRIP_FRAME_MS, StripRecorder } from "./strip";

/** What is sent about a player. `leaving`: the page may be gone right after. */
export type SendPlay = (
  play: { player: string; events: RetentionEvent[] } | { player: string; strip: QuitStrip },
  leaving: boolean,
) => void;

/** Keeps play time current while nothing is marked. */
const TICK_MS = 15_000;
/** Events are sent at most this often. */
const FLUSH_MS = 1000;
/** A frame that took longer than this is noted. */
const LONG_FRAME_MS = 200;
/** What a page that goes away can still send: browsers refuse more than 64 KB in all. */
const LAST_WORDS = 50_000;

/** Records the player on this page until the returned function is called. */
export function recordPlayer(retention: Retention, send: SendPlay): () => void {
  const strip = new StripRecorder();
  let player = retention.playerId;
  let pending: RetentionEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = (leaving = false) => {
    clearTimeout(timer);
    timer = undefined;
    if (pending.length > 0) send({ player, events: pending }, leaving);
    pending = [];
  };
  const offEvents = retention.onEvents((who, events) => {
    if (who !== player) flush();
    player = who;
    pending.push(...events);
    for (const e of events) if (e.id) strip.mark(e.type, e.id, e.outcome);
    timer ??= setTimeout(flush, FLUSH_MS);
  });

  const page = new AbortController();
  const { signal } = page;
  const visibility = () => {
    const hidden = document.visibilityState === "hidden";
    retention.setHidden(hidden);
    if (!hidden) return;
    retention.note({ type: "play" });
    flush(true);
    const last = strip.take(retention.session, retention.playMs());
    if (last) send({ player, strip: last }, true);
  };
  document.addEventListener("visibilitychange", visibility, { signal });
  window.addEventListener(
    "error",
    (e) => retention.note({ type: "error", message: e.message.slice(0, 300) }),
    { signal },
  );
  const where = (e: PointerEvent) => ({
    x: Math.round((e.clientX / Math.max(1, innerWidth)) * 1000) / 1000,
    y: Math.round((e.clientY / Math.max(1, innerHeight)) * 1000) / 1000,
  });
  const early = { signal, capture: true };
  window.addEventListener("pointerdown", (e) => strip.input({ kind: "down", ...where(e) }), early);
  window.addEventListener("pointerup", (e) => strip.input({ kind: "up", ...where(e) }), early);
  window.addEventListener(
    "keydown",
    (e) => {
      // Never what a player types into a field (a name, a chat line).
      const el = e.target as HTMLElement | null;
      if (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "")) return;
      if (!e.repeat) strip.input({ kind: "key", key: e.key });
    },
    early,
  );

  retention.setHidden(document.visibilityState === "hidden");
  retention.note({ type: "play" });
  const tick = setInterval(() => retention.note({ type: "play" }), TICK_MS);
  // Asked for between two frames, so it comes after the game's own: the canvas still has the
  // picture the game just drew. One at a time: a hidden tab has timers but no frames.
  let asked = 0;
  const pictures = setInterval(() => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      strip.frame(document.querySelector("canvas"));
    });
  }, STRIP_FRAME_MS);
  let last = performance.now();
  let frame = requestAnimationFrame(function watch(now) {
    const ms = Math.round(now - last);
    // A hidden tab has no frames; that gap isn't a long one.
    if (ms >= LONG_FRAME_MS && document.visibilityState === "visible")
      retention.note({ type: "long-frame", ms });
    last = now;
    frame = requestAnimationFrame(watch);
  });

  return () => {
    flush();
    offEvents();
    page.abort();
    clearInterval(tick);
    clearInterval(pictures);
    cancelAnimationFrame(asked);
    cancelAnimationFrame(frame);
  };
}

/**
 * A playtest build: everything goes to `url` as `{ player, events }` and `{ player, strip }`. It is
 * the game's own address; a collector that is down never bothers the player.
 */
export function sendPlaytest(retention: Retention, url: string): void {
  recordPlayer(retention, (play, leaving) => {
    let text = JSON.stringify(play);
    if (leaving && "strip" in play) {
      let { frames } = play.strip;
      while (text.length > LAST_WORDS && frames.length > 1) {
        // Every other picture, and always the last one.
        frames = frames.filter((_, i, all) => (all.length - i) % 2 === 1);
        text = JSON.stringify({ ...play, strip: { ...play.strip, frames } });
      }
    }
    // Plain text needs no permission from the collector's server first.
    const body = new Blob([text], { type: "text/plain" });
    if (leaving && navigator.sendBeacon(url, body)) return;
    fetch(url, { method: "POST", body }).catch(() => {});
  });
}
