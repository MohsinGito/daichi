import type { BodyFile } from "@daichi/runtime/rig";
import { describe, expect, it } from "vitest";
import {
  above,
  addDangle,
  addFollow,
  addHandle,
  chainFrom,
  followAmount,
  removeRig,
  rigOn,
  updateRig,
  withFollowAmount,
} from "./rigParts";

const body: BodyFile = {
  template: "humanoid",
  joints: [
    { name: "root", at: [0, 0] },
    { name: "chest", parent: "root", at: [0, -50] },
    { name: "arm", parent: "chest", at: [10, -50] },
    { name: "forearm", parent: "arm", at: [30, -50] },
    { name: "hand", parent: "forearm", at: [50, -50] },
    { name: "tail", parent: "root", at: [-10, 0] },
    { name: "tail2", parent: "tail", at: [-30, 0] },
  ],
  pieces: [],
};

describe("rig parts", () => {
  it("adds a handle bending the two joints above it", () => {
    const { body: b, name } = addHandle(body, "hand");
    expect(name).toBe("hand");
    expect(b.handles).toEqual([{ name: "hand", joint: "hand", chain: ["arm", "forearm"] }]);
    // A second one gets a free name.
    expect(addHandle(b, "hand").name).toBe("hand_2");
  });

  it("leaves the root out of a chain", () => {
    expect(above(body, "chest")).toEqual([]);
    expect(addHandle(body, "chest").body.handles?.[0]?.chain).toBeUndefined();
  });

  it("adds a follow copying the turn of a joint outside it", () => {
    const { body: b } = addFollow(body, "tail");
    expect(b.follows?.[0]).toMatchObject({ joints: ["tail"], mix: { rotate: 1 } });
    expect(b.follows?.[0]?.target).not.toMatch(/^tail/);
    expect(b.follows?.[0]?.target).not.toBe("root");
  });

  it("adds a dangle over the line of joints below", () => {
    expect(chainFrom(body, "tail")).toEqual(["tail", "tail2"]);
    const { body: b } = addDangle(body, "tail");
    expect(b.dangles?.[0]).toMatchObject({
      parent: "root",
      bones: ["tail", "tail2"],
      preset: "hair",
    });
  });

  it("finds a joint's parts and changes or removes them", () => {
    let b = addHandle(body, "hand").body;
    b = addDangle(b, "tail").body;
    expect(rigOn(b, "forearm").handles).toHaveLength(1);
    expect(rigOn(b, "tail2").dangles).toHaveLength(1);
    b = updateRig(b, "handles", "hand", { pin: true, chain: undefined });
    expect(b.handles?.[0]).toEqual({ name: "hand", joint: "hand", pin: true });
    b = removeRig(b, "handles", "hand");
    expect(b.handles).toBeUndefined();
  });

  it("reads and writes a follow's amounts", () => {
    const f = { name: "f", joints: ["a"], target: "b", mix: { rotate: 1 } };
    expect(followAmount(f, "turn")).toBe(1);
    expect(followAmount(f, "move")).toBe(0);
    expect(withFollowAmount(f, "move", 0.5)).toEqual({ rotate: 1, x: 0.5, y: 0.5 });
    expect(
      withFollowAmount({ ...f, mix: { rotate: 1, x: 1, y: 1, scaleX: 1, scaleY: 1 } }, "size", 1),
    ).toBe(1);
  });
});
