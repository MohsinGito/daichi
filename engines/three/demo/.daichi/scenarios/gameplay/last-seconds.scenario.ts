import { type Kit, type Running, round } from "../shared/lagoon";

export const name = "The last seconds";
export const description = "Nearly dark, few crystals left, the drones close by.";
export const inputs = {
  left: { type: "number", label: "Seconds left", default: 8 },
  aboard: { type: "number", label: "Crystals aboard", default: 10 },
  hits: { type: "number", label: "Hits taken", default: 2 },
};

interface Inputs {
  left: number;
  aboard: number;
  hits: number;
}

export async function run({ game }: Running, daichi: Kit, { left, aboard, hits }: Inputs) {
  daichi.step("start", "Round · The light is almost gone");
  const at = { x: 3.4, z: 5.4, heading: -1.4 };
  await round(game, daichi, { left, aboard, hits, score: aboard * 150, at });
}

export const events = {
  "scoop-next": {
    name: "Scoop the next crystal",
    run: ({ game }: Running) => {
      game.collect();
      return `Aboard: ${game.aboard}`;
    },
  },
  "drone-hit": {
    name: "A drone hits",
    run: ({ game }: Running) => {
      game.crash();
      return `Hits taken: ${game.state().hits}`;
    },
  },
};
