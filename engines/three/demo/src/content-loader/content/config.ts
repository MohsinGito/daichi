// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * Configs (doc 18): the values a game is tuned by, in its own `<id>.tuning.json` files. The game
 * reads them with the content loader's `content.config("player")` at the time of use: it returns
 * the same object for the whole run, patched in place when a value changes (a slider, a hot
 * reload, a preset), so code that reads at the time of use never goes stale.
 */

import { classify } from "./content";
import { didYouMean } from "./ids";
import type { Json, JsonObject } from "./json";
import { obj } from "./json";
import type { ContentStore } from "./store";

function clone<T extends Json>(v: T): T {
  return structuredClone(v);
}

/**
 * Makes `target` equal to `source` without replacing it: objects and arrays keep their identity
 * (so references the game holds see the change), only leaves are assigned.
 */
function patchInPlace(target: JsonObject | Json[], source: JsonObject | Json[]): void {
  if (Array.isArray(target) && Array.isArray(source)) {
    target.length = Math.min(target.length, source.length);
    source.forEach((v, i) => {
      const t = target[i];
      if (t !== undefined && sameShape(t, v)) patchInPlace(t as JsonObject, v as JsonObject);
      else target[i] = clone(v);
    });
    return;
  }
  const t = target as JsonObject;
  const s = source as JsonObject;
  for (const k of Object.keys(t)) if (!(k in s)) delete t[k];
  for (const [k, v] of Object.entries(s)) {
    const cur = t[k];
    if (cur !== undefined && sameShape(cur, v)) patchInPlace(cur as JsonObject, v as JsonObject);
    else t[k] = clone(v);
  }
}

function sameShape(a: Json, b: Json): boolean {
  if (Array.isArray(a)) return Array.isArray(b);
  return obj(a) !== undefined && obj(b) !== undefined;
}

function at(values: Json | undefined, path: string[]): Json | undefined {
  let v = values;
  for (const seg of path) {
    if (Array.isArray(v)) v = v[Number(seg)];
    else if (v && typeof v === "object") v = v[seg];
    else return undefined;
  }
  return v;
}

function setAt(values: JsonObject, path: string[], value: Json): boolean {
  const parent = at(values, path.slice(0, -1));
  const key = path[path.length - 1];
  if (key === undefined || !parent || typeof parent !== "object") return false;
  if (Array.isArray(parent)) {
    const i = Number(key);
    if (!Number.isInteger(i) || i < 0 || i >= parent.length) return false;
    parent[i] = clone(value);
  } else {
    if (!(key in parent)) return false;
    parent[key] = clone(value);
  }
  return true;
}

export class Config {
  /** Live objects handed out by `use()`, by id. */
  private live = new Map<string, JsonObject>();
  private listeners = new Set<(id: string) => void>();
  /** Presets applied at runtime (`preset()`), re-applied when the file reloads. */
  private active = new Map<string, string>();

  constructor(private readonly store: ContentStore) {
    store.onChange((files) => {
      const ids = files.flatMap((f) => {
        const slot = classify(f);
        return slot?.kind === "config" ? [slot.id] : [];
      });
      if (ids.length > 0) this.reload(ids);
    });
  }

  private get files(): Record<string, JsonObject> {
    return this.store.content.configs;
  }

  /** A config's values as a live object: the same object all run, patched in place. */
  use(id: string): JsonObject {
    let live = this.live.get(id);
    if (!live) {
      live = this.compute(id) ?? {};
      if (!this.files[id]) {
        this.store.warn(
          `no config "${id}" (no ${id}.tuning.json)${didYouMean(id, Object.keys(this.files))}`,
          {
            code: "config.missing",
            ref: `config:${id}`,
          },
        );
      }
      this.live.set(id, live);
    }
    return live;
  }

  /** Called with a config's id after it changes (a live patch, a hot reload, a preset). */
  onChange(fn: (id: string) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** The presets applied at runtime, by config id (recorded with each session, doc 22). */
  activePresets(): Record<string, string> {
    return Object.fromEntries(this.active);
  }

  /**
   * Applies a preset in memory (a difficulty menu in the shipped game); `null` goes back to the
   * file's values. Returns false when the preset doesn't exist.
   */
  preset(id: string, name: string | null): boolean {
    if (name !== null && !obj(obj(this.files[id]?.presets)?.[name])) {
      this.store.warn(`config "${id}" has no preset "${name}"`, {
        code: "config.preset",
        ref: `config:${id}`,
      });
      return false;
    }
    if (name === null) this.active.delete(id);
    else this.active.set(id, name);
    this.reload([id]);
    return true;
  }

  /** Re-reads changed files into the live objects (in place), then tells listeners. */
  private reload(ids: string[]): void {
    for (const id of ids) {
      const live = this.live.get(id);
      if (!live) continue;
      patchInPlace(live, this.compute(id) ?? {});
    }
    for (const id of ids) for (const fn of this.listeners) fn(id);
  }

  /** The values a file gives now, with the active runtime preset on top. */
  private compute(id: string): JsonObject | undefined {
    const file = this.files[id];
    const values = obj(file?.values);
    if (!values) return undefined;
    const out = clone(values);
    const name = this.active.get(id);
    const preset = name ? obj(obj(file?.presets)?.[name]) : undefined;
    for (const [path, v] of Object.entries(preset ?? {})) setAt(out, path.split("."), v);
    return out;
  }
}
