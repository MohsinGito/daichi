import type { Ending } from "../../../src/game";
import type { Running } from "../../scenarios/shared/lagoon";

export const name = "End the round";
export const description = "Ends the round now, the way you pick, and shows its result.";
export const inputs = {
  how: { type: "choice", label: "How", options: ["won", "time", "sunk"], default: "won" },
};

export function run({ game }: Running, { how }: { how: Ending }) {
  game.finish(how);
  return `Score: ${game.state().score}`;
}
