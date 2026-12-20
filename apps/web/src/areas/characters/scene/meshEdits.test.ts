import type { BodyFile, BodyMesh } from "@mosim/runtime/rig";
import { describe, expect, it } from "vitest";
import {
  addPoint,
  bendJoints,
  clearMesh,
  movePoints,
  nearestPoint,
  pointCount,
  pointsIn,
  removePoints,
  setBendJoints,
  triangulate,
} from "./meshEdits";

/** A 100×100 square on the canvas with one point in the middle. */
const square: BodyMesh = {
  vertices: [0, 0, 100, 0, 100, 100, 0, 100, 50, 50],
  triangles: [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4],
  hull: 4,
  weights: [
    [["a", 1]],
    [["a", 1]],
    [["b", 1]],
    [["b", 1]],
    [
      ["a", 0.5],
      ["b", 0.5],
    ],
  ],
};

const body: BodyFile = {
  template: "humanoid",
  joints: [
    { name: "a", at: [0, 0] },
    { name: "b", parent: "a", at: [0, 50] },
    { name: "c", parent: "b", at: [0, 90] },
  ],
  pieces: [{ name: "arm", image: "parts/arm.png", joint: "a", bones: ["a", "b"], mesh: square }],
};

/** Every point's weights sum to one. */
const normalized = (m: BodyMesh) =>
  m.weights.every((w) => Math.abs(w.reduce((s, [, v]) => s + v, 0) - 1) < 1e-3);

describe("bend joints", () => {
  it("reads bones, else joint and to, else the joint", () => {
    expect(bendJoints({ name: "x", image: "", joint: "a", bones: ["a", "b", "c"] })).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(bendJoints({ name: "x", image: "", joint: "a", to: "b" })).toEqual(["a", "b"]);
    expect(bendJoints({ name: "x", image: "", joint: "a" })).toEqual(["a"]);
  });

  it("adds a joint, and going back to one makes it stiff", () => {
    const three = setBendJoints(body, "arm", ["a", "b", "c"]);
    expect(three.pieces[0]?.bones).toEqual(["a", "b", "c"]);
    const one = setBendJoints(body, "arm", ["a"]);
    expect(one.pieces[0]?.bones).toBeUndefined();
    expect(one.pieces[0]?.mesh).toBeUndefined();
  });

  it("hands a removed joint's pull to the ones left on a hand-edited mesh", () => {
    const painted = {
      ...body,
      pieces: [{ ...body.pieces[0], mesh: { ...square, painted: true } }],
    };
    const next = setBendJoints(painted as BodyFile, "arm", ["a", "c"]);
    const mesh = next.pieces[0]?.mesh as BodyMesh;
    expect(mesh.weights[2]).toEqual([["a", 1]]);
    expect(mesh.weights[4]).toEqual([["a", 1]]);
    expect(normalized(mesh)).toBe(true);
  });

  it("Auto drops the mesh for the engine to make again", () => {
    expect(clearMesh(body, "arm").pieces[0]?.mesh).toBeUndefined();
  });
});

describe("mesh points", () => {
  it("moves points and marks the mesh hand-edited", () => {
    const m = movePoints(square, [4], [5, -5]);
    expect(m.vertices.slice(8)).toEqual([55, 45]);
    expect(m.painted).toBe(true);
    expect(m.triangles).toEqual(square.triangles);
  });

  it("finds points near a spot and in a box", () => {
    expect(nearestPoint(square, [52, 49], 5)).toBe(4);
    expect(nearestPoint(square, [30, 30], 5)).toBe(-1);
    expect(pointsIn(square, [-1, -1], [101, 10])).toEqual([0, 1]);
  });

  it("adds an inside point with blended weights", () => {
    const m = addPoint(square, [75, 25], 4) as BodyMesh;
    expect(pointCount(m)).toBe(6);
    expect(m.hull).toBe(4);
    expect(m.triangles.length).toBe(6 * 3);
    expect(m.weights[5]?.find(([j]) => j === "a")?.[1]).toBeGreaterThan(0.5);
    expect(normalized(m)).toBe(true);
  });

  it("adds an outline point beside the edge it sits by", () => {
    const m = addPoint(square, [50, -2], 4) as BodyMesh;
    expect(m.hull).toBe(5);
    expect(m.vertices.slice(2, 4)).toEqual([50, -2]);
    expect(m.weights[1]).toEqual([["a", 1]]);
    // The old middle point is still inside, now index 5.
    expect(m.vertices.slice(10)).toEqual([50, 50]);
    expect(m.triangles.length).toBe(5 * 3);
  });

  it("ignores a click far from the mesh", () => {
    expect(addPoint(square, [300, 300], 4)).toBeNull();
  });

  it("removes points, keeping an outline of three", () => {
    const m = removePoints(square, [4]) as BodyMesh;
    expect(pointCount(m)).toBe(4);
    expect(m.triangles.length).toBe(2 * 3);
    const corner = removePoints(square, [0]) as BodyMesh;
    expect(corner.hull).toBe(3);
    expect(removePoints(corner, [0])).toBeNull();
  });

  it("triangulates an outline with inside points", () => {
    const tris = triangulate(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [5, 5],
        [2, 2],
      ],
      4,
    );
    expect(tris.length).toBe(6 * 3);
    expect(new Set(tris).size).toBe(6);
  });
});
