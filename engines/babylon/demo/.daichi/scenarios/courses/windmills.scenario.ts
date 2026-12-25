import { type Kit, type Running, roll } from "../shared/roller";

export const name = "Windmill Row";
export const description = "The second course: stepping stones, sweeping arms, a pad and a slope.";
export const quickJump = true;

export const run = ({ game }: Running, daichi: Kit) => roll(game, daichi, "windmills");

export const chapters = {
  pad: {
    name: "Before the pad",
    run: ({ game }: Running, daichi: Kit) =>
      roll(game, daichi, "windmills", { flag: 1, gems: 6, seconds: 13 }),
  },
};
