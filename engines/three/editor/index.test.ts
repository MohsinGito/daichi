import { Group } from "three";
import { describe, expect, it } from "vitest";
import { transformOps } from "./index";

describe("three editor", () => {
  it("makes transform ops for the dragged part", () => {
    const o = new Group();
    o.position.set(1.23456, 2, -3);
    o.rotation.set(0, Math.PI / 2, 0);
    o.scale.set(2, 2, 2);
    expect(transformOps(o, "/root/children/0", { transform: { pos: [0, 0, 0] } }, "pos")).toEqual([
      { op: "add", path: "/root/children/0/transform/pos", value: [1.235, 2, -3] },
    ]);
    expect(transformOps(o, "/root", {}, "rot")).toEqual([
      { op: "add", path: "/root/transform", value: {} },
      { op: "add", path: "/root/transform/rot", value: [0, 90, 0] },
    ]);
    expect(transformOps(o, "/root", { transform: {} }, "scale")).toEqual([
      { op: "add", path: "/root/transform/scale", value: 2 },
    ]);
  });
});
