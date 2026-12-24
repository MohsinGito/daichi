import { afterEach, describe, expect, it, vi } from "vitest";
import { makeKit, Superseded } from "./toolkit";

const frames: FrameRequestCallback[] = [];
vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
const frame = () => {
  for (const run of frames.splice(0)) run(0);
};

const deps = {
  canvas: () => undefined,
  busy: () => false,
  point: () => undefined,
  watch: () => {},
};

afterEach(() => {
  frames.length = 0;
});

describe("makeKit", () => {
  it("stops a run once a newer Scenario starts", async () => {
    const old = makeKit(deps).frames(1);
    const fresh = makeKit(deps).frames(1);
    frame();
    await expect(old).rejects.toBeInstanceOf(Superseded);
    await expect(fresh).resolves.toBeUndefined();
  });

  it("settles when nothing has moved for a few frames, also when the engine answers later", async () => {
    const answers = [true, false, true];
    let asked = 0;
    const kit = makeKit({ ...deps, busy: async () => answers[asked++] ?? false });
    let settled = false;
    void kit.settled().then(() => {
      settled = true;
    });
    while (!settled && asked < 20) {
      await new Promise((done) => setImmediate(done));
      frame();
    }
    expect(asked).toBe(answers.length + 3);
  });
});
