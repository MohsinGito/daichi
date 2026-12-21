import { type ClassValue, clsx } from "clsx";
import { type RefObject, useEffect, useRef } from "react";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge Daichi's custom text sizes, so `text-2xs` is a size, not a colour.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["2xs", "md", "doc"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** `1234` → `1.2k`. */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n / 1000)}k`;
}

/** `n` held between `min` and `max`. */
export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** The last part of a `/` path. */
export function fileName(path: string): string {
  return path.split("/").pop() ?? path;
}

/** Cost in the one format the app uses: `$1.20`. */
export function money(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

/** `3 errors` / `1 error`. */
export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** A relative time: `just now`, `4m ago`, `2h ago`, `Nov 3`. */
export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Calls `onAway` on a press outside `ref`'s element (a small popup closing when clicking
 * elsewhere). Off while `onAway` is undefined.
 */
export function useClickAway(ref: RefObject<HTMLElement | null>, onAway: (() => void) | undefined) {
  const away = useRef(onAway);
  away.current = onAway;
  const on = Boolean(onAway);
  useEffect(() => {
    if (!on) return;
    const down = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) away.current?.();
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [ref, on]);
}
