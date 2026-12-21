import { CH, CHANNELS } from "@daichi/runtime/rig";
import { describe, expect, it } from "vitest";
import { leanOf, leanPose } from "./lean";

const pose = (turns: number[]) => {
  const out = new Float64Array(turns.length * CHANNELS);
  turns.forEach((t, j) => {
    out[j * CHANNELS + CH.rotate] = t;
    out[j * CHANNELS + CH.scaleX] = 1;
    out[j * CHANNELS + CH.scaleY] = 1;
  });
  return out;
};

describe("lean", () => {
  it("sets the in-between part way, keeping pins and hand shapes", () => {
    const setup = pose([0, 0]);
    const next = leanPose(
      { at: 10, role: "breakdown", "foot.l": { pin: true, to: [1, 2] }, arm: { rotate: 5 } },
      ["hip", "arm"],
      setup,
      pose([0, 10]),
      pose([0, 50]),
      0.25,
    );
    expect(next).toEqual({ at: 10, role: "breakdown", "foot.l": { pin: true }, arm: { turn: 20 } });
  });

  it("finds where a pose leans now", () => {
    expect(leanOf(pose([0, 40]), pose([0, 10]), pose([0, 50]), 2)).toBeCloseTo(0.75);
  });
});
