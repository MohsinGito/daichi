import type { BodyFile, MoveFile, Template } from "@mosim/runtime/rig";
import { describe, expect, it } from "vitest";
import {
  deleteJoint,
  duplicateJoint,
  jointName,
  moveTip,
  type Rigging,
  renameJoint,
  setParent,
  splitJoint,
} from "./jointEdits";
import type { Scene } from "./scene";

const body = (): BodyFile => ({
  template: "humanoid",
  joints: [
    { name: "root", at: [50, 100] },
    { name: "hip", parent: "root", at: [50, 80] },
    { name: "arm.r", parent: "hip", at: [60, 60], tip: [80, 60] },
    { name: "hand.r", parent: "arm.r", at: [80, 60], tip: [90, 60] },
    { name: "tail", parent: "hip", at: [40, 80], tip: [10, 80] },
  ],
  stance: { "arm.r": { rotate: 10 } },
  pieces: [
    { name: "torso", image: "t.png", joint: "hip" },
    {
      name: "arm",
      image: "a.png",
      joint: "arm.r",
      bones: ["arm.r", "hand.r"],
      mesh: {
        vertices: [0, 0, 1, 0, 0, 1],
        triangles: [0, 1, 2],
        hull: 3,
        weights: [
          [["arm.r", 1]],
          [
            ["arm.r", 0.5],
            ["hand.r", 0.5],
          ],
          [["hand.r", 1]],
        ],
      },
    },
    { name: "hand", image: "h.png", joint: "hand.r" },
  ],
  follows: [{ name: "glow", joints: ["tail"], target: "hand.r" }],
  points: [{ name: "muzzle", joint: "hand.r", at: [95, 60] }],
});

const scene = (): Scene => ({
  pieces: [
    { name: "torso", image: "t.png", x: 50, y: 80, joint: "hip" },
    { name: "arm", image: "a.png", x: 70, y: 60 },
    { name: "hand", image: "h.png", x: 85, y: 60, joint: "hand.r" },
  ],
  comments: [],
});

const move = (): MoveFile => ({
  name: "wave",
  kind: "action",
  length: 20,
  poses: [
    { at: 0, "hand.r": { to: [1, 2], in: "hip" }, "arm.r": { rotate: 20 } },
    { at: 10, hip: { x: 2 } },
  ],
  curves: {
    "arm.r": {
      rotate: [
        [0, 0],
        [10, 5],
      ],
    },
    hip: { x: [[0, 1]] },
  },
  offsets: { "arm.r": 2 },
  mask: ["arm.r", "hand.r"],
  beats: [{ at: 4, on: "hand.r", signal: "hit" }],
});

const template = {
  handles: [
    { name: "hand.r", joint: "hand.r", chain: ["arm.r"], in: "hip" },
    { name: "hip", joint: "hip", body: true },
  ],
} as unknown as Template;

const rig = (): Rigging => ({ body: body(), scene: scene(), moves: { wave: move() } });

describe("joint names", () => {
  it("makes typed text a name body.json takes, not yet used", () => {
    expect(jointName("Left Arm", [])).toBe("left_arm");
    expect(jointName("Hand.R", [])).toBe("hand.r");
    expect(jointName("2nd bone", [])).toBe("nd_bone");
    expect(jointName("", [])).toBe("joint");
    expect(jointName("hip", ["hip"])).toBe("hip_2");
  });
});

describe("renameJoint", () => {
  it("renames the joint everywhere its name appears", () => {
    const r = renameJoint(rig(), "arm.r", "upper_arm.r", template);
    const b = r.body;
    expect(b.joints.map((j) => j.name)).toContain("upper_arm.r");
    expect(b.joints.find((j) => j.name === "hand.r")?.parent).toBe("upper_arm.r");
    expect(b.stance).toEqual({ "upper_arm.r": { rotate: 10 } });
    const arm = b.pieces.find((p) => p.name === "arm");
    expect(arm?.joint).toBe("upper_arm.r");
    expect(arm?.bones).toEqual(["upper_arm.r", "hand.r"]);
    expect(arm?.mesh?.weights[1]).toEqual([
      ["upper_arm.r", 0.5],
      ["hand.r", 0.5],
    ]);
    // The scene says the arm's joint itself (the body's guess by name goes stale).
    expect(r.scene?.pieces.find((p) => p.name === "arm")?.joint).toBe("upper_arm.r");
    const m = r.moves.wave;
    expect(Object.keys(m?.curves ?? {})).toEqual(["upper_arm.r", "hip"]);
    expect(m?.offsets).toEqual({ "upper_arm.r": 2 });
    expect(m?.mask).toEqual(["upper_arm.r", "hand.r"]);
    expect(m?.poses[0]).toMatchObject({ "upper_arm.r": { rotate: 20 } });
    // The template's hand handle bends a chain through it: written into the body so it follows.
    expect(b.handles).toEqual([
      { name: "hand.r", joint: "hand.r", chain: ["upper_arm.r"], in: "hip" },
    ]);
  });

  it("keeps goals named after a handle, and moves the handle with its joint", () => {
    const r = renameJoint(rig(), "hand.r", "fist.r", template);
    expect(r.body.handles?.[0]).toMatchObject({ name: "hand.r", joint: "fist.r" });
    // The pose still names the handle, which now sits on fist.r.
    expect(r.moves.wave?.poses[0]).toHaveProperty("hand.r");
    expect(r.moves.wave?.beats?.[0]?.on).toBe("fist.r");
    expect(r.body.follows?.[0]?.target).toBe("fist.r");
    expect(r.body.points?.[0]?.joint).toBe("fist.r");
  });

  it("renames a goal on a body handle only the template can describe", () => {
    const r = renameJoint(rig(), "hip", "pelvis", template);
    expect(r.moves.wave?.poses[1]).toEqual({ at: 10, pelvis: { x: 2 } });
    expect(r.moves.wave?.poses[0]?.["hand.r"]).toEqual({ to: [1, 2], in: "pelvis" });
  });

  it("leaves moves that don't name it untouched", () => {
    const other: MoveFile = { name: "idle", kind: "loop", length: 10, poses: [{ at: 0 }] };
    const r = renameJoint({ ...rig(), moves: { idle: other } }, "tail", "tail_base");
    expect(r.moves.idle).toBe(other);
  });
});

describe("deleteJoint", () => {
  it("hands its children, pieces and weights to its parent, and drops its keys", () => {
    const r = deleteJoint(rig(), "arm.r", template);
    if (typeof r === "string") throw new Error(r);
    const b = r.body;
    expect(b.joints.map((j) => j.name)).toEqual(["root", "hip", "hand.r", "tail"]);
    expect(b.joints.find((j) => j.name === "hand.r")?.parent).toBe("hip");
    expect(b.stance).toEqual({});
    const arm = b.pieces.find((p) => p.name === "arm");
    expect(arm?.joint).toBe("hip");
    expect(arm?.bones).toEqual(["hip", "hand.r"]);
    expect(arm?.mesh?.weights[1]).toEqual([
      ["hip", 0.5],
      ["hand.r", 0.5],
    ]);
    const m = r.moves.wave;
    expect(m?.curves).toEqual({ hip: { x: [[0, 1]] } });
    expect(m?.offsets).toEqual({});
    expect(m?.mask).toEqual(["hand.r"]);
    expect(m?.poses[0]).not.toHaveProperty("arm.r");
    expect(r.scene?.pieces.find((p) => p.name === "arm")?.joint).toBe("hip");
  });

  it("lets the first child take the root's place", () => {
    const r = deleteJoint(rig(), "root");
    if (typeof r === "string") throw new Error(r);
    expect(r.body.joints[0]).toEqual({ name: "hip", at: [50, 80] });
  });

  it("keeps the last joint", () => {
    const one: Rigging = {
      body: { template: "prop", joints: [{ name: "root", at: [0, 0] }], pieces: [] },
      scene: null,
      moves: {},
    };
    expect(typeof deleteJoint(one, "root")).toBe("string");
  });
});

describe("duplicateJoint", () => {
  it("copies the joint, those below it and their pieces", () => {
    const r = duplicateJoint(rig(), "arm.r");
    expect(r?.copy).toBe("arm.r_copy");
    const b = r?.rig.body;
    expect(b?.joints.slice(-2)).toEqual([
      { name: "arm.r_copy", parent: "hip", at: [60, 60], tip: [80, 60] },
      { name: "hand.r_copy", parent: "arm.r_copy", at: [80, 60], tip: [90, 60] },
    ]);
    expect(b?.stance?.["arm.r_copy"]).toEqual({ rotate: 10 });
    const copy = b?.pieces.find((p) => p.name === "arm_copy");
    expect(copy?.joint).toBe("arm.r_copy");
    expect(copy?.bones).toEqual(["arm.r_copy", "hand.r_copy"]);
    expect(copy?.mesh?.weights[2]).toEqual([["hand.r_copy", 1]]);
    const s = r?.rig.scene?.pieces.map((p) => [p.name, p.joint]);
    expect(s).toEqual([
      ["torso", "hip"],
      ["arm", undefined],
      ["arm_copy", "arm.r_copy"],
      ["hand", "hand.r"],
      ["hand_copy", "hand.r_copy"],
    ]);
  });
});

describe("setParent", () => {
  it("keeps parents before children when hanging from a later joint", () => {
    const b = setParent(body(), "arm.r", "tail");
    expect(b?.joints.map((j) => j.name)).toEqual(["root", "hip", "tail", "arm.r", "hand.r"]);
    expect(b?.joints.find((j) => j.name === "arm.r")?.parent).toBe("tail");
  });

  it("refuses a loop", () => {
    expect(setParent(body(), "arm.r", "hand.r")).toBeNull();
    expect(setParent(body(), "arm.r", "arm.r")).toBeNull();
  });
});

describe("moveTip", () => {
  it("brings the joints below along when asked", () => {
    const b = moveTip(body(), "arm.r", [100, 60], true);
    expect(b.joints.find((j) => j.name === "arm.r")?.tip).toEqual([100, 60]);
    expect(b.joints.find((j) => j.name === "hand.r")).toMatchObject({
      at: [100, 60],
      tip: [110, 60],
    });
    expect(moveTip(body(), "arm.r", [100, 60], false).joints[3]?.at).toEqual([80, 60]);
  });
});

describe("splitJoint", () => {
  it("turns one joint into an even chain, its children on the last", () => {
    const r = splitJoint(body(), "arm.r", 2);
    if (typeof r === "string") throw new Error(r);
    expect(r.added).toEqual(["arm_2.r"]);
    const j = r.body.joints;
    expect(j.map((x) => x.name)).toEqual(["root", "hip", "arm.r", "arm_2.r", "hand.r", "tail"]);
    expect(j[2]).toMatchObject({ at: [60, 60], tip: [70, 60] });
    expect(j[3]).toMatchObject({ parent: "arm.r", at: [70, 60], tip: [80, 60] });
    expect(j[4]?.parent).toBe("arm_2.r");
    expect(r.body.pieces[1]?.bones).toEqual(["arm.r", "arm_2.r", "hand.r"]);
  });

  it("makes each link shorter than the last when shrinking", () => {
    const r = splitJoint(body(), "tail", 3, true);
    if (typeof r === "string") throw new Error(r);
    const lengths = r.body.joints
      .filter((x) => x.name.startsWith("tail"))
      .map((x) => Math.abs((x.tip?.[0] ?? 0) - x.at[0]));
    expect(lengths[0]).toBeGreaterThan(lengths[1] ?? 0);
    expect(lengths[1]).toBeGreaterThan(lengths[2] ?? 0);
  });

  it("can't split a point", () => {
    const b: BodyFile = {
      template: "prop",
      joints: [{ name: "root", at: [0, 0] }],
      pieces: [],
    };
    expect(typeof splitJoint(b, "root", 3)).toBe("string");
  });
});
