import { type Kit, type Running, run as start } from "../shared/woods";

export const name = "First steps";
export const description = "A new run from the start. Press Space, or tap, to set him off.";
export const quickJump = true;

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Run · The first steps");
  await start(game, daichi);
}
