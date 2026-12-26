// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * The content bundle: a game's content files in one object. They are the game's own files,
 * anywhere in its source (`<id>.screen.json`, `<id>.actor.json`, `<id>.feel.json`, `theme.json`…),
 * named by their path from the game's root (`/src/ui/shop.screen.json`). Live edits and hot reload
 * replace parts of it in place.
 */
import type { Json, JsonObject } from "./json";
import { num, obj, str } from "./json";

/**
 * The content format this reads (doc 25 C4): a file at another version is not used.
 */
const CONTENT_VERSION = 1;

/** Why a content file can't be used at this version, if it can't (missing `version` is 1). */
function versionProblem(rel: string, json: Json | undefined): string | undefined {
  const v = obj(json)?.version;
  if (v === undefined) return undefined;
  if (v === CONTENT_VERSION) return undefined;
  return typeof v === "number" && v > CONTENT_VERSION
    ? `${rel} is content v${v}, newer than this game reads (v${CONTENT_VERSION}): update its content loader`
    : `${rel} is content v${String(v)}; it needs v${CONTENT_VERSION}`;
}

export interface Design {
  width: number;
  height: number;
  /** 0 follows width, 1 follows height (doc 04, canvas scaling). */
  match: number;
}

export interface Content {
  design: Design;
  /**
   * Where the folder the game is served from is, with a trailing `/` (`./` in a build with a
   * relative base). A content file names an asset by its path in it (`assets/ui/gem.png`).
   */
  served: string;
  /** The kit's colours, fonts, text styles and sizes, merged from its files (`kit`). */
  tokens: JsonObject;
  /** Every slice by id, merged from the kit's files. */
  slices: Record<string, JsonObject>;
  /** The kit's files as written; `tokens` and `slices` are made from them. */
  kit: KitFiles;
  /** Screens by id, each with its sample states (`states`, `@repeat` not yet expanded). */
  layouts: Record<string, JsonObject>;
  /** Actors by id: placed in the world, in a scene file, or in a screen. */
  actors: Record<string, JsonObject>;
  scenes: Record<string, JsonObject>;
  feel: Record<string, JsonObject>;
  /** `feel/profile.json`: global knobs every feel player scales by (juice, shake, hitstop, number). */
  feelProfile: JsonObject;
  /** `<id>.tuning.json` by id (doc 18): `{ values, knobs?, presets? }`. Read through `Config`. */
  configs: Record<string, JsonObject>;
  /** Every file by its name: its JSON, or a CSV's text. */
  files: Record<string, Json>;
  /** The name of the file each item is in: `layout:shop` → `/src/ui/shop.screen.json`. */
  paths: Record<string, string>;
}

/**
 * The kit: one file for all of it (`theme.json`), or a `kit/` folder with one file per kind
 * (`colors.json`, `texts.json`, `fonts.json`, `sizes.json`) and one per slice
 * (`slices/<folder>/<id>.slice.json`). The folder's files win over the theme.
 */
interface KitFiles {
  theme?: JsonObject | undefined;
  colors?: JsonObject | undefined;
  texts?: JsonObject | undefined;
  /** Font name → a family (`"Georgia"`) or `{ family, file }` (a font file in the project). */
  fonts?: JsonObject | undefined;
  /** Design size, spacing, radii, touch size. */
  sizes?: JsonObject | undefined;
  slices: Record<string, JsonObject>;
}

const KIT_PARTS = ["colors", "texts", "fonts", "sizes"] as const;
type KitPart = (typeof KIT_PARTS)[number];

const DEFAULT_DESIGN: Design = { width: 720, height: 1280, match: 0.5 };

/**
 * Where a content file lands in the bundle. `part`: a table that a part of the game's loader reads
 * by itself (`economy`, `catalog`, `sound`).
 */
type ContentSlot =
  | { kind: "theme" | `kit-${KitPart}` | "feel-profile" | "part" }
  | { kind: ItemKind; id: string };

type ItemKind = "slice" | "layout" | "actor" | "scene" | "feel" | "config";

/** Folders content files are never read from. */
const NOT_CONTENT = /\/(?:node_modules|dist|public|docs|\.daichi)\//;

/** Known by their name and the folder they are in, wherever the game keeps that folder. */
const PART_FILE =
  /\/(?:audio\/(?:events|buses)|catalog\/monetization|economy\/(?:currencies|sources|sinks|unlocks|tuning))\.json$|\/economy\/(?:curves\/)?[^/]+\.csv$/;

/** Items with a file of their own, by the word before `.json` in its name. */
const SUFFIX = {
  screen: "layout",
  actor: "actor",
  scene: "scene",
  feel: "feel",
  tuning: "config",
} as const;

/**
 * What the file named `rel` is: by its name, or by the folder it is in, wherever the game keeps
 * it. The id is the file name. Mirrors `classify` in `crates/project/src/content.rs`.
 */
export function classify(rel: string): ContentSlot | undefined {
  if (NOT_CONTENT.test(rel)) return undefined;
  const name = rel.slice(rel.lastIndexOf("/") + 1);
  if (name === "theme.json") return { kind: "theme" };
  const kit = rel.lastIndexOf("/kit/");
  const part = kit < 0 ? undefined : kitSlot(rel.slice(kit + 1));
  if (part) return part;
  if (rel.endsWith("/feel/profile.json")) return { kind: "feel-profile" };
  if (PART_FILE.test(rel)) return { kind: "part" };
  const item = /^(.+)\.(screen|actor|scene|feel|tuning)\.json$/.exec(name);
  return item?.[1] ? { kind: SUFFIX[item[2] as keyof typeof SUFFIX], id: item[1] } : undefined;
}

/** A file of a kit folder (`kit/colors.json`, `kit/slices/buttons/primary.slice.json`). */
function kitSlot(rel: string): ContentSlot | undefined {
  const part = /^kit\/(colors|texts|fonts|sizes)\.json$/.exec(rel)?.[1];
  if (part) return { kind: `kit-${part as KitPart}` };
  const slice = /^kit\/slices\/(?:.+\/)?([^/]+)\.slice\.json$/.exec(rel)?.[1];
  return slice ? { kind: "slice", id: slice } : undefined;
}

/** The file an item is in; what it would be called when the game has none. */
export function fileOf(
  content: Content,
  kind: "layout" | "actor" | "scene" | "feel",
  id: string,
): string {
  const word = kind === "layout" ? "screen" : kind;
  return content.paths[`${kind}:${id}`] ?? `${id}.${word}.json`;
}

/** Whether a change to this file can change open screens (`ui`) or built actors and scenes. */
export function affects(rel: string, what: "ui" | "world"): boolean {
  const kind = classify(rel)?.kind;
  if (!kind) return false;
  if (kind === (what === "ui" ? "layout" : "scene")) return true;
  return kind === "actor" || kind === "slice" || kind === "theme" || kind.startsWith("kit-");
}

function tableOf(content: Content, kind: ItemKind): Record<string, JsonObject> {
  return {
    slice: content.kit.slices,
    layout: content.layouts,
    actor: content.actors,
    scene: content.scenes,
    feel: content.feel,
    config: content.configs,
  }[kind];
}

/**
 * Puts one file's JSON (a CSV's text) into the bundle, or removes it when `json` is undefined.
 * Returns the slot so callers can refresh what depends on it.
 */
export function applyFile(
  content: Content,
  rel: string,
  json: Json | undefined,
): ContentSlot | undefined {
  const slot = classify(rel);
  if (!slot) return undefined;
  const problem = versionProblem(rel, json);
  if (problem) {
    console.warn(`[content] ${problem}`);
    return undefined;
  }
  if (json === undefined) delete content.files[rel];
  else content.files[rel] = json;
  const o = obj(json);
  if ("id" in slot) {
    const table = tableOf(content, slot.kind);
    const item = `${slot.kind}:${slot.id}`;
    if (o) {
      // The file's name is its id, whether or not it says so inside.
      table[slot.id] = { ...o, id: slot.id };
      content.paths[item] = rel;
    } else {
      delete table[slot.id];
      delete content.paths[item];
    }
    if (slot.kind === "slice") rebuildKit(content);
  } else if (slot.kind === "feel-profile") {
    content.feelProfile = o ?? {};
  } else if (slot.kind === "theme") {
    content.kit.theme = o;
    content.design = designOf(o, DEFAULT_DESIGN);
    rebuildKit(content);
  } else if (slot.kind !== "part") {
    content.kit[slot.kind.slice(4) as KitPart] = o;
    rebuildKit(content);
  }
  return slot;
}

/** The size screens are laid out for (`design` in a kit file). */
function designOf(file: JsonObject | undefined, fallback: Design): Design {
  const d = obj(file?.design);
  return {
    width: num(d?.width) ?? fallback.width,
    height: num(d?.height) ?? fallback.height,
    match: num(d?.match) ?? fallback.match,
  };
}

function records(v: Json | undefined): Record<string, JsonObject> {
  const out: Record<string, JsonObject> = {};
  for (const [k, item] of Object.entries(obj(v) ?? {})) {
    const o = obj(item);
    if (o && !k.startsWith("$")) out[k] = o;
  }
  return out;
}

/** Makes `tokens` and `slices` from the kit's files. */
function rebuildKit(content: Content): void {
  const k = content.kit;
  const t: JsonObject = { ...(k.theme ?? {}) };
  if (k.colors) t.color = { ...obj(t.color), ...k.colors };
  if (k.texts) t.text = { ...obj(t.text), ...k.texts };
  if (k.fonts) {
    // A font with its file is drawn by its family name once the file has loaded.
    const fonts: JsonObject = { ...obj(t.font) };
    for (const [name, v] of Object.entries(k.fonts)) {
      const family = typeof v === "string" ? v : str(obj(v)?.family);
      if (family) fonts[name] = family;
    }
    t.font = fonts;
  }
  if (k.sizes) Object.assign(t, k.sizes);
  content.tokens = t;
  content.slices = { ...records(k.theme?.slices), ...k.slices };
  content.design = designOf(k.sizes, content.design);
}

/** Font files the kit names (`fonts.json` `{ family, file }`), for a page to load. */
export function kitFontFiles(content: Content): { family: string; file: string }[] {
  const out: { family: string; file: string }[] = [];
  for (const v of Object.values(content.kit.fonts ?? {})) {
    const family = str(obj(v)?.family);
    const file = str(obj(v)?.file);
    if (family && file) out.push({ family, file });
  }
  return out;
}

/** Builds a bundle from `{ "/src/ui/shop.screen.json": json, … }`. */
export function contentFromFiles(
  files: Record<string, Json>,
  served: string = import.meta.env?.BASE_URL ?? "/",
): Content {
  const content: Content = {
    design: DEFAULT_DESIGN,
    served,
    tokens: {},
    slices: {},
    kit: { slices: {} },
    layouts: {},
    actors: {},
    scenes: {},
    feel: {},
    feelProfile: {},
    configs: {},
    files: {},
    paths: {},
  };
  for (const [rel, json] of Object.entries(files)) applyFile(content, rel, json);
  return content;
}

/** URL for an asset a content file names (`assets/ui/gem.png`). */
export function assetUrl(content: Content, path: string): string {
  return /^(https?:|data:|blob:|\/)/.test(path) ? path : content.served + path;
}
