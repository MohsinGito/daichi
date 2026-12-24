import { type Kit, type Running, ship } from "../shared/harbour";

export const name = "How it went";
export const description = "The panel after a ship: all aboard, or all wet.";
export const inputs = {
  how: { type: "choice", label: "How", options: ["won", "lost"], default: "won" },
  ship: { type: "number", label: "Ship", default: 1 },
  score: { type: "number", label: "Score", default: 1240 },
};

interface Inputs {
  how: "won" | "lost";
  ship: number;
  score: number;
}

export async function run({ game }: Running, daichi: Kit, inputs: Inputs) {
  await ship(game, daichi, { ship: inputs.ship - 1, loaded: 4, score: inputs.score });
  daichi.step("moment", inputs.how === "won" ? "All aboard" : "All hearts are gone");
  game.finish(inputs.how);
}
