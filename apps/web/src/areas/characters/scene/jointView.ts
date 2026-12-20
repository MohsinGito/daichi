import { useMemo } from "react";
import { create } from "zustand";

/**
 * Joints hidden or locked on screen, by character (like Spine's eye and lock on bones). Screen
 * only: nothing is saved and the game never sees it. Shared by Build and Animate.
 */
const useJointViews = create<Record<string, { hidden: string[]; locked: string[] }>>(() => ({}));

export interface JointView {
  hidden: ReadonlySet<string>;
  locked: ReadonlySet<string>;
  /** Hides (or shows) the named joints. */
  hide: (names: string[], on: boolean) => void;
  lock: (names: string[], on: boolean) => void;
}

const NONE = { hidden: [] as string[], locked: [] as string[] };

export function useJointView(character: string): JointView {
  const v = useJointViews((s) => s[character] ?? NONE);
  return useMemo(() => {
    const set = (kind: "hidden" | "locked", names: string[], on: boolean) =>
      useJointViews.setState((s) => {
        const was = s[character] ?? NONE;
        const next = new Set(was[kind]);
        for (const n of names) {
          if (on) next.add(n);
          else next.delete(n);
        }
        return { [character]: { ...was, [kind]: [...next] } };
      });
    return {
      hidden: new Set(v.hidden),
      locked: new Set(v.locked),
      hide: (names, on) => set("hidden", names, on),
      lock: (names, on) => set("locked", names, on),
    };
  }, [character, v]);
}
