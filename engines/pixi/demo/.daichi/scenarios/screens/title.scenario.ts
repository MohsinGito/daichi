import { atRest, type Kit, type Running } from "../shared/woods";

export const name = "Title screen";
export const description = "The game as it opens: he stands in the woods, a long way from his bed.";
export const quickJump = true;

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Title · Before setting off");
  game.title();
  await atRest(game, daichi);
}
