// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * What the game's content does only in dev: a file saved on disk or tweaked in an editor is
 * replaced while the game runs, and an open editor hears what was built and may play one thing.
 * A build has none of it.
 */
import type { JsonObject } from "./json";
import { str } from "./json";

/**
 * Dev only, on `window`: `{ file, json }` replaces a content file (`json: null` removes it; a CSV
 * is its text).
 */
export const FILE_EVENT = "content:file";
/**
 * Dev only, on `window`: `{ kind, id, file?, object }` for each thing built from a content file,
 * and again each time a screen is laid out.
 */
export const BUILT_EVENT = "content:built";
/** Dev only, on `window`: a `PlayAsk`, for the game to play with its own loader and sound. */
export const PLAY_EVENT = "content:play";

export interface Built {
  kind: string;
  id: string;
  file?: string;
  object: unknown;
}

/**
 * A problem only the running game sees: data code didn't pass, a tap handler on a missing node,
 * a feel target that isn't there. `code` is stable (`data.missing`); `file` is the content file.
 */
export interface RuntimeIssue {
  code: string;
  message: string;
  ref?: string;
  node?: string;
  file?: string;
}

export type IssueDetail = Omit<RuntimeIssue, "message">;

/** A constant, so a build leaves out what only dev runs. */
export const DEV: boolean = import.meta.env?.DEV === true;

/**
 * Keeps `files` (by path) current while the game runs, and calls `changed` with each one that was
 * replaced. The editor reloads the page for a saved file that nothing takes this way.
 */
export function keepCurrent(
  files: Record<string, unknown>,
  changed: (file: string) => void = () => {},
): void {
  if (!DEV || typeof window === "undefined") return;
  window.addEventListener(FILE_EVENT, (e) => {
    const { file, json } = (e as CustomEvent<{ file: string; json: unknown }>).detail;
    if (!(file in files)) return;
    e.preventDefault();
    files[file] = json ?? undefined;
    changed(file);
  });
}

/** What an editor asks to play, and where: an object or a point of the running game. */
export interface PlayAsk {
  id: string;
  at?: unknown;
  /** The scene it plays in, for an engine that runs several at once. */
  scene?: unknown;
}

/** Answers an editor that asks for a feel file; `fn` returns whether the game has it. */
export function onPlay(fn: (ask: PlayAsk) => boolean): void {
  if (!DEV || typeof window === "undefined") return;
  window.addEventListener(PLAY_EVENT, (e) => {
    if (fn((e as CustomEvent<PlayAsk>).detail)) e.preventDefault();
  });
}

/** Tells an open editor what was built. */
export function built(detail: Built): void {
  if (!DEV || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(BUILT_EVENT, { detail }));
}

/** One layer of a feel file: its label in the file, and the file's id. */
export interface BuiltLayer {
  label: string | undefined;
  of: string | undefined;
}

/** Tells an open editor that a layer of a feel file starts now (`id` is the layer's type). */
export function builtLayer(feel: JsonObject, layer: JsonObject): void {
  const object: BuiltLayer = { label: str(layer.label), of: str(feel.id) };
  built({ kind: "layer", id: str(layer.type) ?? "?", object });
}

/** `console.warn`, once per message and only in dev. */
export function warner(tag: string): (message: string) => void {
  const said = new Set<string>();
  return (message) => {
    if (!DEV || said.has(message)) return;
    said.add(message);
    console.warn(`[${tag}] ${message}`);
  };
}

/** Files by name instead of path: `{ sources: … }` for `/src/economy/sources.json`. */
export function byName<T>(files: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(files).map(([path, v]) => [path.replace(/^.*\/|\.[^./]+$/g, ""), v]),
  );
}
