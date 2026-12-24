import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { expect, it, vi } from "vitest";
import { followDrawing } from "./drawing";

// The older package: a game has one or the other.
vi.mock("babylonjs", () => ({ default: {} }));

/** WebGPU's engine is listed while it is made, and only then starts the list it goes on with. */
class StartsAnotherList extends NullEngine {
  constructor() {
    super();
    this.scenes = [];
  }
}

it("hears of each scene once, in engines made before it and after", async () => {
  const early = new NullEngine();
  const first = new Scene(early);
  const seen: Scene[] = [];
  followDrawing(
    (scene) => seen.push(scene),
    () => {},
  );
  const second = new Scene(early);
  const third = new Scene(new NullEngine());
  const engine = new StartsAnotherList();
  await Promise.resolve();
  const fourth = new Scene(engine);
  expect(seen).toEqual([first, second, third, fourth]);
});
