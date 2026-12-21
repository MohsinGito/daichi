import { describe, expect, it } from "vitest";
import { grabbed, grabWeights } from "./bendBrush";

describe("bend brush", () => {
  it("grabs the points near the pointer, the nearest the most", () => {
    const w = grabWeights([0, 0, 5, 0, 20, 0], [0, 0], 10);
    expect(w[0]).toBe(1);
    expect(w[1]).toBeGreaterThan(0);
    expect(w[1]).toBeLessThan(1);
    expect(w[2]).toBe(0);
  });

  it("turns a drag in rig space back into canvas offsets through each point's turn", () => {
    // Point 0 drawn as is but flipped up (canvas y down, rig y up); point 1 turned a quarter.
    const turn = Float64Array.from([1, 0, 0, -1, 0, -1, -1, 0]);
    const out = grabbed([1, 1], Float64Array.from([1, 0.5]), turn, [2, 4]);
    expect(out[0]).toBeCloseTo(3);
    expect(out[1]).toBeCloseTo(-3);
    // Point 1: rig (2, 4) = (−dy, −dx) → dx = −4, dy = −2, at half weight.
    expect(out[2]).toBeCloseTo(-2);
    expect(out[3]).toBeCloseTo(-1);
  });
});
