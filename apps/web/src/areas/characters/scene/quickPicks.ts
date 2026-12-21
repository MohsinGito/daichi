import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { create } from "zustand";
import { typing } from "@/areas/shared/canvas/CanvasViewport";

/**
 * Quick picks, the same in Build and Animate: Alt+1–9 keeps the joints picked now under that
 * number, Shift+1–9 picks them again, and Mod+[ / Mod+] step back and forward through earlier
 * picks. Kept per character while the app runs (screen only, never in the game).
 */
interface Picks {
  slots: Record<number, string[]>;
  /** Earlier picks, oldest first, and where we are in them. */
  trail: string[][];
  at: number;
}

const usePicks = create<Record<string, Picks>>(() => ({}));
const EMPTY: Picks = { slots: {}, trail: [], at: -1 };
const same = (a: string[] | undefined, b: string[]) =>
  a?.length === b.length && a.every((n, i) => n === b[i]);

export function useQuickPicks(
  character: string,
  picked: string[],
  onPick: (names: string[]) => void,
  /** Joints that still exist (a kept pick drops renamed or deleted ones). */
  exists: (name: string) => boolean,
  active = true,
) {
  const stepping = useRef(false);
  const key = picked.join("\n");
  // Each new pick joins the trail (a step back or on doesn't).
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the pick changes
  useEffect(() => {
    if (stepping.current) {
      stepping.current = false;
      return;
    }
    if (!picked.length) return;
    usePicks.setState((s) => {
      const p = s[character] ?? EMPTY;
      if (same(p.trail[p.at], picked)) return s;
      const trail = [...p.trail.slice(0, p.at + 1), picked].slice(-50);
      return { [character]: { ...p, trail, at: trail.length - 1 } };
    });
  }, [character, key]);

  const latest = useRef({ picked, onPick, exists });
  latest.current = { picked, onPick, exists };
  useEffect(() => {
    if (!active) return;
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const { picked, onPick, exists } = latest.current;
      const p = usePicks.getState()[character] ?? EMPTY;
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
      const mod = e.metaKey || e.ctrlKey;
      const live = (names: string[] | undefined) => (names ?? []).filter(exists);
      if (digit && e.altKey && !mod && !e.shiftKey) {
        if (!picked.length) return;
        usePicks.setState({ [character]: { ...p, slots: { ...p.slots, [digit]: picked } } });
        toast(`Kept as ${digit}: Shift+${digit} picks it again`);
      } else if (digit && e.shiftKey && !mod && !e.altKey) {
        const names = live(p.slots[Number(digit)]);
        if (!names.length) return;
        onPick(names);
      } else if (mod && !e.altKey && (e.key === "[" || e.key === "]")) {
        const by = e.key === "[" ? -1 : 1;
        let at = p.at + by;
        while (at >= 0 && at < p.trail.length && !live(p.trail[at]).length) at += by;
        const names = live(p.trail[at]);
        if (!names.length) return;
        usePicks.setState({ [character]: { ...p, at } });
        stepping.current = !same(picked, names);
        onPick(names);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [character, active]);
}
