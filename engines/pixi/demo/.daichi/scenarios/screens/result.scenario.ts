import type { From } from "../../../src/game";
import { atRest, type Kit, type Running, run as start } from "../shared/woods";

export const name = "Home at last";
export const description = "The end of the way, and what he brought. The other end is a chapter.";

async function end({ game }: Running, daichi: Kit, from: From) {
  await start(game, daichi, from);
  game.setOff();
  if (from.hearts === 1) game.meet("stone");
  await daichi.until(() => game.phase === "result", "the result");
  await atRest(game, daichi);
}

export async function run(running: Running, daichi: Kit) {
  daichi.step("start", "Result · He is home");
  await end(running, daichi, { way: 0.99, hearts: 2, caps: 112 });
}

export const chapters = {
  tired: {
    name: "He sits down",
    run: (running: Running, daichi: Kit) =>
      end(running, daichi, { way: 0.62, hearts: 1, caps: 57 }),
  },
};
