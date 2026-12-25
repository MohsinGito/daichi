import type { BodyFile } from "@daichi/runtime/rig";
import type { MoveFile } from "@daichi/runtime/tools/anim";
import { describe, expect, it } from "vitest";
import type { Rigging } from "./jointEdits";
import {
  addCorner,
  addOther,
  cutBy,
  directionTo,
  maskCuts,
  othersOf,
  removeCorner,
  removeOther,
  renameOther,
  updateOther,
} from "./others";

const body: BodyFile = {
  template: "humanoid",
  joints: [{ name: "hip", at: [0, 0] }],
  pieces: [
    { name: "back", image: "back.png", joint: "hip" },
    { name: "hand", image: "hand.png", joint: "hip" },
    { name: "front", image: "front.png", joint: "hip" },
  ],
};
const tri: [number, number][] = [
  [0, 0],
  [10, 0],
  [0, 10],
];

describe("hit boxes, masks and points", () => {
  it("adds each with a free name and lists them", () => {
    let b = addOther(body, { kind: "hitbox", name: "hand", joint: "hip", polygon: tri });
    expect(b.name).toBe("hand_2");
    b = addOther(b.body, { kind: "point", name: "Muzzle", joint: "hip", at: [5, 5], rotate: 90 });
    expect(b.name).toBe("muzzle");
    b = addOther(b.body, {
      kind: "mask",
      name: "pocket",
      joint: "hip",
      polygon: tri,
      from: "hand",
    });
    expect(othersOf(b.body).map((o) => `${o.kind}:${o.name}`)).toEqual([
      "hitbox:hand_2",
      "mask:pocket",
      "point:muzzle",
    ]);
    const moved = updateOther(b.body, "muzzle", { at: [1, 2], rotate: undefined });
    expect(moved.points?.[0]).toEqual({ name: "muzzle", joint: "hip", at: [1, 2] });
  });

  it("renames and removes with their keys in moves", () => {
    const { body: b } = addOther(body, {
      kind: "hitbox",
      name: "hurt",
      joint: "hip",
      polygon: tri,
    });
    const move = {
      name: "hit",
      deforms: { hurt: [[0, [0, 0, 1, 0, 0, 0]]] },
    } as unknown as MoveFile;
    const r: Rigging = { body: b, scene: null, moves: { hit: move } };
    const { rig, to } = renameOther(r, "hurt", "Hurt Box");
    expect(to).toBe("hurt_box");
    expect(rig.body.hitboxes?.[0]?.name).toBe("hurt_box");
    expect(Object.keys(rig.moves.hit?.deforms ?? {})).toEqual(["hurt_box"]);
    const gone = removeOther(rig, "hurt_box");
    expect(gone.body.hitboxes).toBeUndefined();
    expect(gone.moves.hit?.deforms).toBeUndefined();
  });

  it("knows the layers a mask cuts", () => {
    const m = { name: "pocket", joint: "hip", polygon: tri, from: "hand", end: "front" };
    expect(maskCuts(body, m)).toEqual(["hand", "front"]);
    expect(maskCuts(body, { ...m, end: undefined } as never)).toEqual(["hand"]);
    expect([...cutBy({ ...body, masks: [m] }).keys()]).toEqual(["hand", "front"]);
  });

  it("edits a shape's points and a point's direction", () => {
    expect(addCorner(tri, [5, 0.5], 3)).toEqual([
      [0, 0],
      [5, 0.5],
      [10, 0],
      [0, 10],
    ]);
    expect(addCorner(tri, [50, 50], 3)).toBeNull();
    expect(removeCorner(tri, 0)).toBeNull();
    expect(directionTo([0, 0], [0, -10])).toBe(90);
  });
});
