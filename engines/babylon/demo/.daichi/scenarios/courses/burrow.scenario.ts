import { type Kit, type Running, roll } from "../shared/roller";

export const name = "Bumble Burrow";
export const description = "The last course: bumbles that throw the marble back, and ferries.";
export const quickJump = true;

export const run = ({ game }: Running, daichi: Kit) => roll(game, daichi, "burrow");

export const chapters = {
  lift: {
    name: "At the lift",
    run: ({ game }: Running, daichi: Kit) =>
      roll(game, daichi, "burrow", { flag: 1, gems: 4, seconds: 10 }),
  },
  ferries: {
    name: "At the two ferries",
    run: ({ game }: Running, daichi: Kit) =>
      roll(game, daichi, "burrow", { flag: 2, gems: 7, seconds: 20 }),
  },
};
