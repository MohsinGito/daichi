/**
 * Joins a Godot game to Daichi. Godot's side is `host/host.gd`: it hands over one function, which
 * answers everything. Most answers are there at once; a Scenario and an Action take their time.
 */
import { type Field, type Hooks, join, type Thing } from "@daichi/kit";
import type { Json } from "@daichi/runtime/content/json";
import type { GodotEditor } from "../editor/index";

interface Answer {
  ok(json: string): void;
  fail(why: string): void;
  /** A Scenario names what it does. */
  step?: ((kind: string, label: string, details: string) => void) | undefined;
}

/** What the two sides leave for each other in the page. */
interface Page {
  daichiGodot?: (what: string, given: string, answer: Answer) => void;
  daichiHeard?: (kind: "script" | "error" | "warning", text: string, lines: string) => void;
}
const page = window as Page;
const canvas = () => document.querySelector("canvas") ?? undefined;

/** What Godot knows at once. */
export function ask<T>(what: string, ...given: unknown[]): T {
  let out: unknown;
  page.daichiGodot?.(what, JSON.stringify(given), {
    ok: (json) => {
      out = JSON.parse(json);
    },
    fail: (why) => {
      throw new Error(why);
    },
  });
  return out as T;
}

/** What takes Godot a while. */
function wait(what: string, given: unknown[], step?: Answer["step"]): Promise<unknown> {
  return new Promise((done, fail) =>
    page.daichiGodot?.(what, JSON.stringify(given), {
      step,
      ok: (json) => done(JSON.parse(json)),
      // Without the way it came through Godot's wasm: that says nothing to anybody.
      fail: (why) => fail(Object.assign(new Error(why), { stack: why })),
    }),
  );
}

/** A value of the running game: `value("Level:score")`, `value("Level/Hero:position:x")`. */
export const value = (path: string) => ask<number | string | boolean | null>("value", path);
/** How many things are in a group: `count("enemies")`. */
export const count = (group: string) => ask<number>("count", group);

/** Godot counts the canvas's own pixels, Daichi the page's. */
function sharpness(): number {
  const it = canvas();
  return it?.clientWidth ? it.width / it.clientWidth : 1;
}

/** Scene view's handles, once Daichi asked for them. */
let editor: GodotEditor | undefined;

const daichi = join({ id: "godot", version: "4" });

page.daichiHeard = (kind, text, lines) => {
  const plain = lines.replaceAll("res://", "");
  if (kind === "warning") daichi.log("warn", `${text}\n${plain}`);
  else daichi.error(text, plain);
};

const hooks: Hooks = {
  canvas,
  game: { value, count },
  busy: () => ask("busy"),
  seed: (n) => ask("seed", n),
  scene: () => ask<string>("scene") || undefined,
  numbers: () => ask("numbers"),
  capture: {
    hide({ debug, ui }) {
      const hidden = ask("hide", { debug, ui });
      return () => ask("hide", hidden);
    },
  },
  config: (id, values) => ask("config", id, values),
  scenario: (id, inputs, { step }) =>
    wait("scenario", [id, inputs], (kind, label, details) =>
      step(kind as "start", label, JSON.parse(details)),
    ),
  action: (id, inputs) => wait("action", [id, inputs]),
  tree: () => ask<Thing[]>("tree"),
  rects(only) {
    // Asked whenever something may have moved.
    editor?.refresh();
    const by = sharpness();
    const found = ask<Record<string, [number, number, number, number]>>("rects", only ?? null);
    return Object.fromEntries(
      Object.entries(found).map(([id, [x, y, w, h]]) => [
        id,
        { x: x / by, y: y / by, w: w / by, h: h / by },
      ]),
    );
  },
  pick: (x, y) => ask<string | null>("pick", x * sharpness(), y * sharpness()) ?? undefined,
  props: (id) => ask<Field[] | null>("props", id) ?? undefined,
  set: (id, key, value) => ask("set", id, key, value),
  write: (id, keys) => ask<Json>("write", id, keys) ?? undefined,
  // A thumbnail of a scene is only looked at.
  async editor(host) {
    if (!daichi.page.mode.link) return undefined;
    const { GodotEditor } = await import("../editor/index");
    editor = new GodotEditor(host, { ask, sharpness, alone: daichi.page.alone });
    return editor;
  },
};

const up = () => daichi.ready(hooks);
if (page.daichiGodot) up();
else addEventListener("daichi-godot", up, { once: true });
