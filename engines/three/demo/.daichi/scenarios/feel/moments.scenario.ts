import { atRest, type Kit, type Running, round } from "../shared/lagoon";

export const name = "Scoops and bumps";
export const description = "A crystal comes aboard, a chain builds, a drone hits: each up close.";

/** Beside the crystal in the middle of the lagoon. */
const beside = { x: 1.4, z: 1.6, heading: 0 };

async function pickups({ game }: Running, daichi: Kit, times: number) {
  await round(game, daichi, { at: beside });
  // The crystal it stands beside first.
  for (const index of [7, 6, 9].slice(0, times)) {
    game.collect(index);
    await daichi.frames(30);
  }
  await atRest(game, daichi);
}

async function bump({ game }: Running, daichi: Kit) {
  await round(game, daichi, { at: beside });
  game.crash();
  await atRest(game, daichi);
}

export async function run(running: Running, daichi: Kit) {
  daichi.step("start", "Round · Beside a crystal");
  await pickups(running, daichi, 1);
  await bump(running, daichi);
}

export const chapters = {
  pickup: {
    name: "A crystal comes aboard",
    run: (running: Running, daichi: Kit) => pickups(running, daichi, 1),
  },
  chain: {
    name: "A chain of three",
    run: (running: Running, daichi: Kit) => pickups(running, daichi, 3),
  },
  crash: {
    name: "A drone hits the skiff",
    run: bump,
  },
};
