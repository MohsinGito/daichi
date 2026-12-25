import type { CurveKey } from "@daichi/runtime/rig";
import type { MoveFile } from "@daichi/runtime/tools/anim";
import { describe, expect, it } from "vitest";
import {
  adjustKeys,
  channelCurve,
  copyKeys,
  curveKindOf,
  keyId,
  offsetKeys,
  pasteKeys,
  setCurveKind,
} from "./keying";

const loop = (rotate: CurveKey[]): MoveFile => ({
  name: "idle",
  kind: "loop",
  fps: 30,
  length: 40,
  poses: [{ at: 0 }],
  curves: { arm: { rotate } },
});

/** The played value at a frame (the curve view's line, sampled every half frame). */
const playedAt = (m: MoveFile, f: number) =>
  channelCurve(m, "arm", "rotate").line.find(([x]) => Math.abs(x - f) < 1e-6)?.[1] ?? Number.NaN;

describe("curve buttons", () => {
  it("sets the gap before a last key, and Bezier resets handles", () => {
    const m = loop([
      [0, 5, "smooth"],
      [10, 20, 3, 4],
      [20, 7],
    ]);
    const stepped = setCurveKind(m, [keyId("arm", "rotate", 20)], "step");
    expect(stepped.curves?.arm?.rotate?.[1]).toEqual([10, 20, "step"]);
    expect(curveKindOf(stepped, [keyId("arm", "rotate", 20)])).toBe("step");
    const bezier = setCurveKind(m, [keyId("arm", "rotate", 10)], "smooth");
    expect(bezier.curves?.arm?.rotate?.[1]).toEqual([10, 20, "smooth"]);
  });
});

describe("adjust", () => {
  it("moves every picked key by the same amount (Spine's example)", () => {
    const m = loop([
      [0, 0],
      [10, 50],
      [20, 85],
    ]);
    m.curves = { ...m.curves, leg: { rotate: [[10, 3]] } };
    const ids = [0, 10, 20].map((f) => keyId("arm", "rotate", f));
    const out = adjustKeys(
      m,
      [...ids, keyId("leg", "rotate", 10)],
      new Map([["arm", { rotate: 15 }]]),
    );
    expect(out.curves?.arm?.rotate?.map((k) => k[1])).toEqual([15, 65, 100]);
    expect(out.curves?.leg?.rotate).toEqual([[10, 3]]);
  });
});

describe("paste", () => {
  it("pastes keys from several joints onto the joints each maps to", () => {
    const m = loop([[4, 10]]);
    m.curves = { ...m.curves, leg: { rotate: [[6, 20]] } };
    const clip = copyKeys(m, [keyId("arm", "rotate", 4), keyId("leg", "rotate", 6)]);
    const out = pasteKeys(
      m,
      clip,
      30,
      new Map([
        ["arm", "hand"],
        ["leg", "foot"],
      ]),
    );
    expect(out.move.curves?.hand?.rotate).toEqual([[30, 10]]);
    expect(out.move.curves?.foot?.rotate).toEqual([[32, 20]]);
  });
});

describe("offset", () => {
  const keys: CurveKey[] = [
    [0, 5, "smooth"],
    [10, 20, "smooth"],
    [20, -10, "smooth"],
    [30, 8, "smooth"],
    [40, 5, "smooth"],
  ];
  const all = keys.map((k) => keyId("arm", "rotate", k[0]));

  it("wraps every key round the loop and the curve plays the same, just later", () => {
    const m = loop(keys);
    const out = offsetKeys(m, all, 5, { from: 0, to: 40 });
    expect(out.uneven).toEqual([]);
    for (let f = 0; f <= 40; f += 0.5) {
      const was = playedAt(m, (((f - 5) % 40) + 40) % 40);
      expect(playedAt(out.move, f)).toBeCloseTo(was, 3);
    }
    // A key where it loops, at both ends, and the ends match.
    const frames = out.move.curves?.arm?.rotate?.map((k) => k[0]);
    expect(frames?.[0]).toBe(0);
    expect(frames?.at(-1)).toBe(40);
    expect(playedAt(out.move, 0)).toBeCloseTo(playedAt(out.move, 40), 6);
  });

  it("adds no second seam key when worked out again from the first move", () => {
    const m = loop(keys);
    const once = offsetKeys(m, all, 8, { from: 0, to: 40 });
    const again = offsetKeys(m, all, 8 + 4, { from: 0, to: 40 });
    expect(again.move.curves?.arm?.rotate?.length).toBe(once.move.curves?.arm?.rotate?.length);
    expect(offsetKeys(m, all, 0, { from: 0, to: 40 }).move).toBe(m);
  });

  it("leaves a row whose ends differ", () => {
    const m = loop([
      [0, 5],
      [10, 20],
      [40, 9],
    ]);
    const out = offsetKeys(m, [keyId("arm", "rotate", 10)], 4, { from: 0, to: 40 });
    expect(out.uneven).toEqual(["arm"]);
    expect(out.move.curves).toEqual(m.curves);
  });

  it("uses the loop range, and keys outside it stay", () => {
    const m = loop([
      [0, 5],
      [10, 0],
      [15, 30],
      [20, 0],
      [40, 5],
    ]);
    const out = offsetKeys(m, [keyId("arm", "rotate", 15)], 3, { from: 10, to: 20 });
    const rot = out.move.curves?.arm?.rotate ?? [];
    expect(rot.filter((k) => k[0] < 10 || k[0] > 20)).toEqual([
      [0, 5],
      [40, 5],
    ]);
    expect(rot.find((k) => k[0] === 18)?.[1]).toBe(30);
    expect(out.ids).toEqual([keyId("arm", "rotate", 18)]);
  });
});
