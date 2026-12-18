import { create } from "zustand";

/** The outfit each character shows, shared by Pose and Moves (none: the base look). */
const useWorn = create<{ worn: Record<string, string> }>(() => ({ worn: {} }));

/** The outfit character `id` shows (`null`: the base look), and a setter. */
export function useWornOutfit(id: string): [string | null, (outfit: string | null) => void] {
  const worn = useWorn((s) => s.worn[id] ?? null);
  const set = (outfit: string | null) =>
    useWorn.setState((s) => {
      const next = { ...s.worn };
      if (outfit) next[id] = outfit;
      else delete next[id];
      return { worn: next };
    });
  return [worn, set];
}
