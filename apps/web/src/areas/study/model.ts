import { create } from "zustand";
import type { AreaLight } from "@/generated/AreaLight";
import type { ItemKind } from "@/generated/ItemKind";
import type { PartInfo } from "@/generated/PartInfo";

/** Where Study is, from its route path (`docs/plans/study.md`). */
export type StudyRoute =
  | { page: "home" }
  | { page: "bring" }
  | { page: "ours" }
  /** `#/study/game/<game>[/<section>]`: the game's page, scrolled to a section. */
  | { page: "game"; game: string; section?: string }
  /** `#/study/game/<game>/all[/<kind>[/<item>]]`: everything it has. */
  | { page: "all"; game: string; kind?: ItemKind; item?: string };

export function parseRoute(path: readonly string[]): StudyRoute {
  const [first, game, second, kind, item] = path;
  if (first === "bring" || first === "ours") return { page: first };
  if (first === "game" && game) {
    if (second === "all") {
      const known = KINDS.find((k) => k.kind === kind)?.kind;
      return {
        page: "all",
        game,
        ...(known ? { kind: known } : {}),
        ...(known && item ? { item } : {}),
      };
    }
    return { page: "game", game, ...(second ? { section: second } : {}) };
  }
  return { page: "home" };
}

/** The route path of a game's "See all", on one kind and one thing. */
export function allPath(game: string, kind?: ItemKind, item?: string): string[] {
  return ["game", game, "all", ...(kind ? [kind] : []), ...(kind && item ? [item] : [])];
}

/** The kinds of things a game has, in plain words. */
export const KINDS: { kind: ItemKind; label: string; one: string }[] = [
  { kind: "character", label: "Characters", one: "character" },
  { kind: "screen", label: "Screens", one: "screen" },
  { kind: "art", label: "Art", one: "picture" },
  { kind: "clip", label: "Clips", one: "clip" },
  { kind: "sound", label: "Sounds", one: "sound" },
  { kind: "doc", label: "Docs", one: "doc" },
  { kind: "table", label: "Tables", one: "table" },
  { kind: "timing", label: "Timings", one: "timing" },
];

export function kindLabel(kind: ItemKind): string {
  return KINDS.find((k) => k.kind === kind)?.label ?? kind;
}

/** `3 screens`, `1 clip`. */
export function countOf(n: number, kind: ItemKind): string {
  const one = KINDS.find((k) => k.kind === kind)?.one ?? kind;
  return `${n.toLocaleString()} ${n === 1 ? one : one === "character" ? "characters" : `${one}s`}`;
}

/** What a part of a game is, in a word or two. */
export function partLabel(p: PartInfo): string {
  if (p.kind === "link") {
    return { store: "Store page", video: "Video", wiki: "Wiki", web: "Web game" }[p.link ?? "web"];
  }
  return {
    idea: "Idea",
    doc: "Doc",
    image: "Pictures",
    video: "Video",
    link: "Link",
    app: "App",
    folder: "Folder",
    other: "File",
  }[p.kind];
}

/** How each light reads, and its tone. */
export const LIGHTS: Record<AreaLight, { word: string; tone: "ok" | "iris" | "info" | "muted" }> = {
  learned: { word: "Known", tone: "ok" },
  reading: { word: "Reading now", tone: "iris" },
  found: { word: "Found, not read yet", tone: "info" },
  none: { word: "Not found yet", tone: "muted" },
};

/** A light, as it reads while the study runs (or doesn't: nobody is reading then). */
export function lightNow(light: AreaLight, studying: boolean, known: boolean): AreaLight {
  if (light === "reading" && !studying) return known ? "learned" : "none";
  return light;
}

/** A cited or shown file: its path and the second it points at (`clip.mp4@3.2`). */
export function splitAt(at: string): { path: string; seconds?: number } {
  const i = at.lastIndexOf("@");
  const t = i > 0 ? Number(at.slice(i + 1)) : Number.NaN;
  return Number.isFinite(t) ? { path: at.slice(0, i), seconds: t } : { path: at };
}

const ext = (path: string) => path.split(".").pop()?.toLowerCase() ?? "";

export function isPicture(path: string): boolean {
  return ["png", "jpg", "jpeg", "webp", "gif", "img"].includes(ext(path));
}

export function isClip(path: string): boolean {
  return ["mp4", "webm", "mov", "m4v"].includes(ext(path));
}

export function isSound(path: string): boolean {
  return ["ogg", "mp3", "wav", "m4a", "aac", "flac", "opus"].includes(ext(path));
}

/** Pictures the core makes small previews of (`/fp/`): PNG, WebP and redrawn pages. */
export function hasPreview(path: string): boolean {
  return ["png", "webp", "html"].includes(ext(path));
}

/** Words cut short, for the name a thing drags into the chat by. */
export function short(text: string, max = 48): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** `12.4` → `0:12`. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** `1234567` → `1.2 MB`. */
export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** The picture or clip shown big over the page (one at a time). */
export const useLightbox = create<{
  open: { path: string; seconds?: number; caption?: string } | null;
  show: (at: string, caption?: string) => void;
  close: () => void;
}>((set) => ({
  open: null,
  show: (at, caption) => set({ open: { ...splitAt(at), ...(caption ? { caption } : {}) } }),
  close: () => set({ open: null }),
}));
