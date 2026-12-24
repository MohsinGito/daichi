/**
 * What happened in a Three.js game (doc 29, dev only): sounds played and the game's own
 * feel files played, noted without anything in the game's code. Three has no scenes or camera
 * effects of its own, so those are what a take can compare. A take keeps the list; its replay
 * compares.
 */

import { happened } from "@daichi/kit/take";
import { BUILT_EVENT, type Built } from "@daichi/runtime/content/dev";
import { Audio } from "three";

let installed = false;

/** `jump` for `/assets/sfx/jump.ogg?v=2`. */
export function soundName(src: string): string {
  const file = src.split(/[?#]/)[0]?.split("/").pop() ?? "";
  const dot = file.lastIndexOf(".");
  return (dot > 0 ? file.slice(0, dot) : file) || "?";
}

/** Calls `note(this)` before each call of `proto[name]`. */
function before<T extends object>(proto: T, name: string, note: (self: T) => void): void {
  const target = proto as Record<string, unknown>;
  const original = target[name];
  if (typeof original !== "function") return;
  target[name] = function (this: T, ...args: unknown[]) {
    try {
      note(this);
    } catch {
      // never break the game for a note
    }
    return (original as (...a: unknown[]) => unknown).apply(this, args);
  };
}

export function installHappened(): void {
  if (installed) return;
  installed = true;
  // Three's own audio: its name when the game gave it one.
  before(Audio.prototype, "play", (a) => happened.note(`sound:${a.name || "?"}`));
  // Plain `<audio>` and `new Audio(src)`: the file's name.
  if (typeof HTMLMediaElement !== "undefined") {
    before(HTMLMediaElement.prototype, "play", (el) => {
      if (el instanceof HTMLAudioElement)
        happened.note(`sound:${soundName(el.currentSrc || el.src)}`);
    });
  }
  // The game's own loader announces each feel file it plays (when is noted as a moment).
  window.addEventListener(BUILT_EVENT, (e) => {
    const { kind, id } = (e as CustomEvent<Built>).detail;
    if (kind === "feel") happened.list.push(`effect:${id}`);
  });
}
