import { type Kit, type Running, run as start } from "../shared/woods";

export const name = "Nearly home";
export const description = "The last stretch, as fast as he gets, with one heart left.";

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Run · The last stretch");
  await start(game, daichi, { way: 0.82, hearts: 1, caps: 90 });
}
