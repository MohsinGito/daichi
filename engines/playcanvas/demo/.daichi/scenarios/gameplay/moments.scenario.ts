import { type Kit, type Running, ship } from "../shared/harbour";

export const name = "Landings and splashes";
export const description = "The moments one feels, each right before it happens.";

export async function run({ game }: Running, daichi: Kit) {
  daichi.step("start", "Duckling · Three pieces aboard");
  await ship(game, daichi, { loaded: 3 });
}

export const chapters = {
  perfect: {
    name: "A perfect landing",
    run: async ({ game }: Running, daichi: Kit) => {
      await ship(game, daichi, { loaded: 3 });
      daichi.step("moment", "Lands right in the middle");
      game.dropPerfectly();
      await daichi.until(() => game.loaded === 4, "it to land");
    },
  },
  splash: {
    name: "Into the water",
    run: async ({ game }: Running, daichi: Kit) => {
      await ship(game, daichi, { loaded: 3 });
      daichi.step("moment", "Misses the ship");
      game.dropBeside();
      await daichi.until(() => game.hearts === 2, "the splash");
    },
  },
  "sails-off": {
    name: "The ship is full",
    run: async ({ game }: Running, daichi: Kit) => {
      await ship(game, daichi, { loaded: 5, score: 700 });
      daichi.step("moment", "The last piece lands, and off it goes");
      game.dropPerfectly();
      await daichi.until(() => game.phase === "won", "the ship to leave");
    },
  },
};
