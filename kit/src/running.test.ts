import { expect, test, vi } from "vitest";
import { Running } from "./running";

test("nothing starts before the game's own side has run and its numbers are in", async () => {
  let ran = () => {};
  const running = new Running(
    new Promise<void>((done) => {
      ran = done;
    }),
  );
  let game: unknown;
  let numbers = 0;
  running.onReady(async () => {
    await new Promise((done) => setTimeout(done, 5));
    numbers++;
  });
  const up = vi.fn(() => {
    ({ game } = running.hooks);
  });
  void running.up.then(up);

  // The engine's side finds the game by itself; this game's side says what only it knows.
  running.ready({ game: "the engine" });
  await new Promise((done) => setTimeout(done, 20));
  expect(up).not.toHaveBeenCalled();
  running.ready({ game: "the game" });
  ran();
  await vi.waitFor(() => expect(up).toHaveBeenCalled());
  expect(game).toBe("the game");
  expect(numbers).toBe(2);
});
