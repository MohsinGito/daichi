import type { MoveFile } from "@daichi/runtime/tools/anim";
import { describe, expect, it } from "vitest";
import { keyId } from "./keying";
import {
  copyPicked,
  deletePicked,
  duplicatePicked,
  layerId,
  pastePicked,
  poseId,
  slidePicked,
} from "./picks";

const move = (): MoveFile => ({
  name: "wave",
  kind: "action",
  fps: 30,
  length: 40,
  poses: [{ at: 0 }, { at: 10 }, { at: 20 }],
  curves: {
    // Anchors at the poses, a key at 15.
    arm: {
      rotate: [
        [10, 0],
        [15, 30],
        [20, 0],
      ],
    },
  },
  looks: { hand: [[12, "fist"]] },
});

describe("picked poses and keys", () => {
  it("duplicates picked keys starting the frame after the last", () => {
    const one = duplicatePicked(move(), [keyId("arm", "rotate", 15)]);
    expect(one.move.curves?.arm?.rotate?.map((k) => k[0])).toEqual([10, 15, 16, 20]);
    expect(one.ids).toEqual([keyId("arm", "rotate", 16)]);
    const two = duplicatePicked(move(), [keyId("arm", "rotate", 10), keyId("arm", "rotate", 15)]);
    expect(two.move.curves?.arm?.rotate?.map((k) => k[0])).toEqual([10, 15, 16, 20, 21]);
  });

  it("slides poses, layer and joint keys together", () => {
    const ids = [
      poseId(2),
      keyId("arm", "rotate", 15),
      layerId({ kind: "look", piece: "hand", at: 12 }),
    ];
    const r = slidePicked(move(), ids, 4);
    expect(r.move.poses.map((p) => p.at)).toEqual([0, 10, 24]);
    // The pose's resting key goes with it.
    expect(r.move.curves?.arm?.rotate?.map((k) => k[0])).toEqual([10, 19, 24]);
    expect(r.move.looks?.hand?.[0]?.[0]).toBe(16);
    expect(r.ids).toContain(poseId(2));
  });

  it("keeps the first pose where it is", () => {
    const r = slidePicked(move(), [poseId(0), poseId(1)], 3);
    expect(r.move.poses.map((p) => p.at)).toEqual([0, 13, 20]);
  });

  it("a pose landing on one that stays replaces it", () => {
    const r = slidePicked(move(), [poseId(1)], 10);
    expect(r.move.poses.map((p) => p.at)).toEqual([0, 20]);
    expect(r.ids).toEqual([poseId(1)]);
  });

  it("deletes poses (not the first) and keys", () => {
    const out = deletePicked(move(), [
      poseId(0),
      poseId(2),
      layerId({ kind: "look", piece: "hand", at: 12 }),
    ]);
    expect(out.poses.map((p) => p.at)).toEqual([0, 10]);
    expect(out.looks).toBeUndefined();
  });

  it("copies and pastes poses with their keys, spaced as they were", () => {
    const m = move();
    const clip = copyPicked(m, [poseId(1), keyId("arm", "rotate", 15)]);
    const r = pastePicked(m, clip, 30);
    expect(r.move.poses.map((p) => p.at)).toEqual([0, 10, 20, 30]);
    expect(r.move.curves?.arm?.rotate?.some((k) => k[0] === 35 && k[1] === 30)).toBe(true);
  });
});
