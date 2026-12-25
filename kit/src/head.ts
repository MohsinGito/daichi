/**
 * The first script in a page Daichi opened: the page's time, its sound and its console go through
 * Daichi before any library keeps one of their functions for itself. The Vite plugin writes it into
 * the page, and `daichi show` does the same for a page it films, as one classic script
 * (`crates/engine/bundles/head.js`). Whoever imports this file gets what is there already, or puts
 * it there.
 */
import { type Clock, installClock } from "./clock";
import { type GameConsole, installConsole } from "./console";
import { installSound, type PageSound } from "./sound";

declare global {
  var __daichiHead:
    | {
        clock: Clock;
        sound: PageSound;
        output: GameConsole;
        /** What the engine's `game` hook gives: for `daichi link eval`. */
        readonly game?: unknown;
      }
    | undefined;
}

globalThis.__daichiHead ??= {
  clock: installClock(),
  sound: installSound(),
  output: installConsole(),
};

export const { clock, sound, output } = globalThis.__daichiHead;
