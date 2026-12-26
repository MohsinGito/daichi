import type { Kind } from "../../../src/course";
import { atRest, type Kit, type Running, run as start } from "../shared/woods";

export const name = "Up close";
export const description = "A stomp, a bump and a glowcap, each on its own.";

async function stomp({ game }: Running, daichi: Kit) {
  await start(game, daichi, { before: "beetle" });
  const { caps } = game.run;
  game.stomp();
  await daichi.until(() => game.run.caps > caps, "the ground to shake");
  await atRest(game, daichi);
}

async function meet({ game }: Running, daichi: Kit, kind: Kind) {
  await start(game, daichi, { before: kind });
  game.meet(kind);
  await atRest(game, daichi);
}

export async function run(running: Running, daichi: Kit) {
  daichi.step("start", "Run · Just before a beetle");
  await stomp(running, daichi);
}

export const chapters = {
  stomp: { name: "A stomp turns a beetle over", run: stomp },
  bump: {
    name: "He bumps into a beetle",
    run: (running: Running, daichi: Kit) => meet(running, daichi, "beetle"),
  },
  cap: {
    name: "He takes a glowcap",
    run: (running: Running, daichi: Kit) => meet(running, daichi, "glowcap"),
  },
};
