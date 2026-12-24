/** Which line of the game's code made each thing PixiJS shows, noted while it is made. */
import { madeHere } from "@daichi/kit";

type Class = new (...args: unknown[]) => object;

const above = (made: object) => Object.getPrototypeOf(made) as object;

/** What makes a thing of a class: its constructors, and functions like `Sprite.from` before them. */
const makers = new WeakMap<object, object[]>();
function makersOf(made: object, end: object): object[] {
  let list = makers.get(made);
  if (!list) {
    list = [];
    for (let c = made; c !== end; c = above(c)) {
      for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(c)))
        if (name.startsWith("from") && typeof value === "function") list.push(value);
      list.push(c);
    }
    makers.set(made, list);
  }
  return list;
}

const noted = new WeakSet<object>();

/**
 * Notes the line of every thing made from here on. `container`: PixiJS's `Container`, or a class of
 * the game's above it. They all come from one class that can tell of events; between the two goes one
 * that also notes where it was called.
 */
export function noteLines(container: object): void {
  let base = container;
  while (above(above(base)) !== Function.prototype) base = above(base);
  if (noted.has(base)) return;
  noted.add(base);
  const events = above(base) as Class;
  function Noted(this: unknown, ...args: unknown[]): object {
    const made = new.target as unknown as Class;
    const thing = Reflect.construct(events, args, made);
    madeHere(thing, makersOf(made, Noted));
    return thing;
  }
  Noted.prototype = events.prototype;
  Object.setPrototypeOf(Noted, events);
  Object.setPrototypeOf(base, Noted);
}
