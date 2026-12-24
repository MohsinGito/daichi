import type { MoveFile } from "@daichi/runtime/tools/anim";
import { describe, expect, it } from "vitest";
import {
  changedChannels,
  channelCurve,
  cleanKeys,
  copyKeys,
  deleteKeys,
  easeKeys,
  keyId,
  keyState,
  lastKeyFrame,
  ownKeys,
  pasteKeys,
  scaleKeys,
  setKeyKind,
  shiftKeys,
  slideKeys,
} from "./keying";

const move = (): MoveFile => ({
  name: "wave",
  kind: "action",
  fps: 30,
  length: 30,
  poses: [{ at: 0 }, { at: 20 }],
  curves: {
    arm: {
      // Anchors at the poses, a key at 10.
      rotate: [
        [0, 0, "smooth"],
        [10, 30, "smooth"],
        [20, 0, "smooth"],
      ],
      x: [[6, 4]],
    },
  },
});

describe("own keys", () => {
  it("leaves out the anchors at poses", () => {
    expect(ownKeys(move(), "arm").map((k) => [k.ch, k.frame])).toEqual([
      ["x", 6],
      ["rotate", 10],
    ]);
  });

  it("tells keyed here, elsewhere and none", () => {
    expect(keyState(move(), "arm", 10, ["rotate"])).toBe("here");
    expect(keyState(move(), "arm", 6, ["rotate"])).toBe("elsewhere");
    expect(keyState(move(), "arm", 6, ["scaleX"])).toBe("none");
  });

  it("keeps a zero key between poses (the user made it)", () => {
    const m = move();
    m.curves = { arm: { rotate: [[8, 0]] } };
    expect(ownKeys(m, "arm")).toHaveLength(1);
  });
});

describe("key edits", () => {
  it("deletes keys, and a channel left all zero goes", () => {
    const next = deleteKeys(move(), [keyId("arm", "rotate", 10)]);
    expect(next.curves?.arm?.rotate).toBeUndefined();
    expect(next.curves?.arm?.x).toEqual([[6, 4]]);
  });

  it("slides keys and returns their new ids", () => {
    const { move: next, ids } = shiftKeys(move(), [keyId("arm", "rotate", 10)], 3);
    expect(ids).toEqual([keyId("arm", "rotate", 13)]);
    expect(next.curves?.arm?.rotate?.map((k) => k[0])).toEqual([0, 13, 20]);
  });

  it("sets how a key leaves", () => {
    const next = setKeyKind(move(), [keyId("arm", "rotate", 10)], "step");
    expect(next.curves?.arm?.rotate?.[1]).toEqual([10, 30, "step"]);
  });

  it("copies and pastes keys at the playhead, keeping their spacing", () => {
    const clip = copyKeys(move(), [keyId("arm", "x", 6), keyId("arm", "rotate", 10)]);
    expect(clip.map((c) => c.offset).sort()).toEqual([0, 4]);
    const { move: next, ids } = pasteKeys(move(), clip, 22);
    expect(ids.sort()).toEqual([keyId("arm", "rotate", 26), keyId("arm", "x", 22)].sort());
    expect(next.curves?.arm?.x).toEqual([
      [6, 4],
      [22, 4],
    ]);
  });
});

describe("more key edits", () => {
  it("cleans up keys that change nothing", () => {
    const m = move();
    m.curves = {
      arm: {
        // 10 sits on the straight line from 5 to 15: it changes nothing.
        x: [
          [5, 10],
          [10, 15],
          [15, 20],
        ],
        y: [[8, 0]],
      },
    };
    const { move: next, removed } = cleanKeys(m);
    expect(next.curves?.arm?.x?.map((k) => k[0])).toEqual([5, 15]);
    expect(next.curves?.arm?.y).toBeUndefined();
    expect(removed).toBe(2);
    expect(cleanKeys(move()).removed).toBe(0);
  });

  it("pastes one joint's keys onto another", () => {
    const clip = copyKeys(move(), [keyId("arm", "x", 6)]);
    const { ids } = pasteKeys(move(), clip, 12, ["leg"]);
    expect(ids).toEqual([keyId("leg", "x", 12)]);
  });

  it("slides later keys along, wraps round a loop and copies", () => {
    const later = slideKeys(move(), [keyId("arm", "x", 6)], 2, { later: true });
    // The anchors at poses stay: only the joint's own keys slide.
    expect(later.move.curves?.arm?.rotate?.map((k) => k[0])).toEqual([0, 12, 20]);
    expect(later.move.curves?.arm?.x?.map((k) => k[0])).toEqual([8]);
    const wrapped = slideKeys(move(), [keyId("arm", "rotate", 10)], 25, { wrap: 30 });
    expect(wrapped.ids).toEqual([keyId("arm", "rotate", 5)]);
    const copied = slideKeys(move(), [keyId("arm", "x", 6)], 4, { copy: true });
    expect(copied.move.curves?.arm?.x?.map((k) => k[0])).toEqual([6, 10]);
  });

  it("stretches timing about a frame", () => {
    const m = move();
    m.curves = {
      arm: {
        x: [
          [4, 1],
          [8, 2],
        ],
      },
    };
    const { ids } = scaleKeys(m, [keyId("arm", "x", 4), keyId("arm", "x", 8)], 4, 2);
    expect(ids.sort()).toEqual([keyId("arm", "x", 12), keyId("arm", "x", 4)].sort());
  });

  it("bends a key with slopes and shapes a gap with presets", () => {
    const flat = easeKeys(move(), [keyId("arm", "rotate", 10)], "flat");
    expect(flat.curves?.arm?.rotate?.[1]).toEqual([10, 30, 0, 0]);
    const eased = easeKeys(move(), [keyId("arm", "rotate", 10)], "easeOut");
    expect(eased.curves?.arm?.rotate?.find((k) => k[0] === 20)?.[2]).toBe(0);
    const bounce = easeKeys(move(), [keyId("arm", "rotate", 10)], "bounce");
    expect(bounce.curves?.arm?.rotate?.length).toBeGreaterThan(3);
    const { keys, line } = channelCurve(move(), "arm", "rotate");
    expect(keys.map((k) => k.frame)).toEqual([0, 10, 20]);
    expect(line.find(([f]) => f === 10)?.[1]).toBe(30);
  });

  it("finds the channels that differ from rest", () => {
    const rest = { rotate: 0, x: 0, y: 0, scaleX: 1, scaleY: 1, shearX: 0, shearY: 0 };
    expect(changedChannels({ ...rest, rotate: 360, y: 3 }, rest)).toEqual(["y"]);
  });
});

describe("lastKeyFrame", () => {
  it("finds the latest key of any kind", () => {
    const m: MoveFile = {
      ...move(),
      poses: [{ at: 0 }, { at: 12 }],
      curves: { arm: { rotate: [[20, 5]] } },
      looks: { hand: [[44, null]] },
      beats: [{ at: 30 }],
    };
    expect(lastKeyFrame(m)).toBe(44);
  });
});
