import { create } from "zustand";

/** The outfits each character wears, shared by Build and Animate (none: the base look). */
const useWorn = create<{ worn: Record<string, string[]> }>(() => ({ worn: {} }));
const NONE: string[] = [];

/**
 * The outfits character `id` wears (empty: the base look), and a setter. Several can be worn at
 * once; keep them in the outfit list's order, since a later one covers an earlier one where both
 * set the same piece (as in the game's `wear`).
 */
export function useWornOutfits(id: string): [string[], (outfits: string[]) => void] {
  const worn = useWorn((s) => s.worn[id] ?? NONE);
  const set = (outfits: string[]) =>
    useWorn.setState((s) => {
      const next = { ...s.worn };
      if (outfits.length) next[id] = outfits;
      else delete next[id];
      return { worn: next };
    });
  return [worn, set];
}

/** The worn outfits that still exist, in the outfit list's order (top to bottom). */
export function wornIn(outfits: string[], worn: string[]): string[] {
  return outfits.filter((o) => worn.includes(o));
}
