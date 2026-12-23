import { create } from "zustand";

export type Theme = "dark" | "light" | "system";
export type Density = "comfortable" | "compact";
/** User-action colour; AI stays iris whatever this is. */
export type Accent = "orange" | "mint" | "amber" | "teal" | "blue" | "rose";
export type FontSize = "small" | "default" | "large" | "larger";

interface Preferences {
  theme: Theme;
  density: Density;
  reduceMotion: boolean;
  accent: Accent;
  fontSize: FontSize;
  /** Tabs the user turned on or off in Settings · Tabs; the rest follow `tabShown`'s defaults. */
  tabs: Record<string, boolean>;
  set: (patch: Partial<Omit<Preferences, "set">>) => void;
}

const KEY = "daichi.preferences";

/** Bumped when a default changes; older saves drop the values that were only the old default. */
const VERSION = 3;

function load(): Partial<Preferences> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Preferences> & {
      v?: number;
    };
    // Before v3 every change saved the old default accents (coral, mint); the default is orange now.
    if ((saved.v ?? 1) < 3 && /^(coral|mint)$/.test(saved.accent ?? "")) delete saved.accent;
    delete saved.v;
    return saved;
  } catch {
    return {};
  }
}

/** Appearance and tab preferences: one set for every project, kept in local storage. */
export const usePreferences = create<Preferences>()((set, get) => ({
  theme: "dark",
  density: "comfortable",
  reduceMotion: false,
  accent: "orange",
  fontSize: "default",
  tabs: {},
  ...load(),
  set: (patch) => {
    set(patch);
    const { theme, density, reduceMotion, accent, fontSize, tabs } = get();
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ v: VERSION, theme, density, reduceMotion, accent, fontSize, tabs }),
      );
    } catch {
      // storage unavailable
    }
  },
}));

// Each open project is its own window with its own copy: take in what another window saves, so a
// change shows everywhere and an old copy never gets saved over it.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) usePreferences.setState(load());
  });
}

/** Tabs that start off (Settings · Tabs turns them on): all but Play, Assets, Releases and Animation. */
const OFF_AT_FIRST = new Set([
  "code",
  "build",
  "study",
  "design",
  "directions",
  "testing",
  "studio",
  "reskin",
  "economy",
  "progression",
  "liveops",
  "monetization",
  "retention",
]);

/** Whether a rail tab shows: Play always; the rest as the user set them, else their default. */
export function tabShown(tabs: Record<string, boolean>, id: string): boolean {
  if (id === "play") return true;
  return tabs[id] ?? !OFF_AT_FIRST.has(id);
}

/** Applies preferences to `<html>` (theme tokens, motion). */
export function applyPreferences(
  p: Pick<Preferences, "theme" | "density" | "reduceMotion"> &
    Partial<Pick<Preferences, "accent" | "fontSize">>,
) {
  const root = document.documentElement;
  const dark =
    p.theme === "dark" ||
    (p.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark" : "light";
  root.classList.toggle("dark", dark);
  root.dataset.density = p.density;
  root.dataset.reduceMotion = String(p.reduceMotion);
  root.dataset.accent = p.accent ?? "orange";
  root.dataset.fontSize = p.fontSize ?? "default";
  // The desktop window's controls are drawn by the OS over the header: match the theme.
  const css = getComputedStyle(root);
  const chrome = css.getPropertyValue("--chrome").trim();
  const muted = css.getPropertyValue("--muted").trim();
  if (chrome && muted) void window.daichi?.setTitleBar(chrome, muted).catch(() => {});
}
