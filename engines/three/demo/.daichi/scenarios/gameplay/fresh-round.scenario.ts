import { type Kit, type Running, round } from "../shared/lagoon";

export const name = "A fresh round";
export const description = "Full light, full hull, every crystal still out there.";
export const quickJump = true;

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Round · All twelve crystals to find");
  await round(game, daichi);
}
