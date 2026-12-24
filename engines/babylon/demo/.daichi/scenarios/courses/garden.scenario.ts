import { type Kit, type Running, roll } from "../shared/roller";

export const name = "Garden Steps";
export const description = "The first course: a bridge, two hops, a slope and a ferry.";
export const quickJump = true;
export const inputs = {
  seconds: { type: "number", label: "Seconds on the clock", default: 0 },
  gems: { type: "number", label: "Gems taken already", default: 0 },
};

export const run = (
  { game }: Running,
  daichi: Kit,
  { seconds, gems }: { seconds: number; gems: number },
) => roll(game, daichi, "garden", { seconds, gems });

export const chapters = {
  ferry: {
    name: "At the ferry",
    run: ({ game }: Running, daichi: Kit) =>
      roll(game, daichi, "garden", { flag: 1, gems: 6, seconds: 14 }),
  },
};
