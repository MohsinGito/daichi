import { expect, test, vi } from "vitest";
import { Running } from "./running";
import { GameTime } from "./time";

const frames: (() => void)[] = [];
vi.mock("./head", () => ({
  clock: {
    held: true,
    real: { setTimeout },
    step: async () => {
      for (const run of frames.splice(0)) run();
    },
  },
}));

test("what an engine does only in a frame gets done while the game stands still", async () => {
  const time = new GameTime(new Running());
  const action = new Promise<string>((done) => {
    frames.push(() => frames.push(() => done("Balls: 4")));
  });
  expect(await time.untilDone(action)).toBe("Balls: 4");
});
