import { atRest, type Kit, type Running } from "../shared/lagoon";

export const name = "Title screen";
export const description = "The game as it opens: the skiff waits at its mooring.";
export const quickJump = true;

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Title · Before setting out");
  game.title();
  await atRest(game, daichi);
}
