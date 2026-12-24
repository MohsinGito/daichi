import type { Kind } from "./cargo";

export interface Plan {
  name: string;
  colour: string;
  /** How wide its deck is, in m. */
  deck: number;
  /** How far it leans to each side, in degrees. */
  rock: number;
  /** What it takes aboard, first to last. */
  cargo: Kind[];
}

/** The ships of a day at the harbour, one after the other. */
export const SHIPS: Plan[] = [
  {
    name: "Duckling",
    colour: "#f2b632",
    deck: 2.6,
    rock: 0.4,
    cargo: ["crate", "crate", "long", "crate", "crate", "crate"],
  },
  {
    name: "Old Marge",
    colour: "#2f8f8b",
    deck: 2.5,
    rock: 1.1,
    cargo: ["crate", "long", "crate", "tall", "long", "safe", "crate", "crate"],
  },
  {
    name: "Queen Bee",
    colour: "#d9534a",
    deck: 2.4,
    rock: 1.8,
    cargo: ["long", "safe", "crate", "tall", "crate", "long", "crate", "safe", "tall", "crate"],
  },
];
