import { SHIPS } from "../../../src/ships";
import { type Kit, type Running, ship } from "../shared/harbour";

export const name = "A fresh ship";
export const description = "An empty ship under the crane, the first piece on the rope.";
export const quickJump = true;
export const inputs = {
  ship: {
    type: "choice",
    label: "Ship",
    options: SHIPS.map(({ name }) => name),
    default: "Duckling",
  },
};

export async function run({ game }: Running, daichi: Kit, inputs: { ship: string }) {
  daichi.step("start", `${inputs.ship} · Nothing aboard yet`);
  const at = SHIPS.findIndex(({ name }) => name === inputs.ship);
  await ship(game, daichi, { ship: at });
}
