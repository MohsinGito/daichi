/**
 * Which app is the game's: the newest that has drawn something. A game may make it late, again for
 * a new round, twice at the start (React does while one develops, and the first stays empty), or
 * long before it has loaded what goes in it.
 */
import type { AppBase } from "playcanvas";
import { eachApp } from "./library";

const known = new WeakSet<AppBase>();
const drawn: AppBase[] = [];

/** The game's app now. */
export const now = (): AppBase | undefined => drawn.at(-1);

/** `onStart` runs for each app before anything is in it, `onChange` when `now()` is another one. */
export function followApps(onStart: (app: AppBase) => void, onChange: () => void): void {
  eachApp((app) => {
    // One without a picture, as a server or a test makes it.
    if (known.has(app) || app.graphicsDevice.isNull) return;
    known.add(app);
    onStart(app);
    const drawing = app.on("frameend", () => {
      if (app.root.children.length === 0) return;
      drawing.off();
      drawn.push(app);
      onChange();
    });
    app.once("destroy", () => {
      const at = drawn.indexOf(app);
      if (at < 0) return;
      drawn.splice(at, 1);
      onChange();
    });
  });
}
