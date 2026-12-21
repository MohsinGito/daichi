import { type BodyFile, buildBody, Rig } from "@daichi/runtime/rig";
import { describe, expect, it } from "vitest";
import { clearStance, moveBones, setupValues, withStance } from "./stance";

const body = (): BodyFile => ({
  template: "humanoid",
  canvas: [200, 200],
  joints: [
    { name: "hip", at: [100, 100] },
    { name: "arm", parent: "hip", at: [100, 60] },
    { name: "hand", parent: "arm", at: [140, 60], tip: [170, 60] },
  ],
  pieces: [],
});

const world = (b: BodyFile, name: string) => {
  const built = buildBody(b);
  const rig = new Rig(built.rig);
  rig.update(0, "off");
  const i = built.joint(name);
  return { at: rig.origin(i), angle: rig.angle(i) };
};

describe("default pose", () => {
  it("turns a joint to the wanted local value", () => {
    const b = body();
    const built = buildBody(b);
    const from = setupValues(built, "arm");
    const next = withStance(
      b,
      built,
      [{ joint: "arm", want: { rotate: (from?.rotate ?? 0) + 30 } }],
      false,
    );
    expect(next.stance?.arm?.rotate).toBe(30);
    expect(setupValues(buildBody(next), "arm")?.rotate).toBeCloseTo((from?.rotate ?? 0) + 30, 1);
  });

  it("sizes and slants a joint, leaving plain values out", () => {
    const b = body();
    const built = buildBody(b);
    const next = withStance(b, built, [{ joint: "arm", want: { scaleX: 2, shearY: 0 } }], false);
    expect(next.stance?.arm).toEqual({ scaleX: 2 });
    expect(setupValues(buildBody(next), "arm")?.scaleX).toBe(2);
  });

  it("moves only the bone when the pictures stay", () => {
    const b = body();
    const built = buildBody(b);
    const v = setupValues(built, "hand");
    const turned = moveBones(b, built, [
      { joint: "hand", want: { rotate: (v?.rotate ?? 0) + 90 } },
    ]);
    const hand = turned.joints.find((j) => j.name === "hand");
    expect(hand?.at).toEqual([140, 60]);
    // 90° counter-clockwise on the stage is up on the drawing (y down).
    expect(hand?.tip?.[0]).toBeCloseTo(140, 1);
    expect(hand?.tip?.[1]).toBeCloseTo(30, 1);
    expect(turned.stance).toBeUndefined();
    const after = setupValues(buildBody(turned), "hand");
    expect(after?.rotate).toBeCloseTo((v?.rotate ?? 0) + 90, 1);
  });

  it("shifts a joint by its parent's local axes", () => {
    const b = body();
    const built = buildBody(b);
    const from = setupValues(built, "hand");
    const next = withStance(b, built, [{ joint: "hand", want: { x: (from?.x ?? 0) + 10 } }], false);
    const to = setupValues(buildBody(next), "hand");
    expect(to?.x).toBeCloseTo((from?.x ?? 0) + 10, 1);
    expect(to?.y).toBeCloseTo(from?.y ?? 0, 1);
  });

  it("keeps children where they were when asked", () => {
    const b = body();
    const built = buildBody(b);
    const was = world(b, "hand");
    const from = setupValues(built, "arm");
    const want = { rotate: (from?.rotate ?? 0) + 40 };
    const kept = withStance(b, built, [{ joint: "arm", want }], true);
    const now = world(kept, "hand");
    expect(now.at[0]).toBeCloseTo(was.at[0], 0);
    expect(now.at[1]).toBeCloseTo(was.at[1], 0);
    expect(now.angle).toBeCloseTo(was.angle, 0);
    // Without it, the hand swings with the arm.
    const moved = world(withStance(b, built, [{ joint: "arm", want }], false), "hand");
    expect(Math.hypot(moved.at[0] - was.at[0], moved.at[1] - was.at[1])).toBeGreaterThan(5);
  });

  it("clears a joint back to the drawn pose", () => {
    const b = { ...body(), stance: { arm: { rotate: 20 } } };
    expect(clearStance(b, "arm").stance).toBeUndefined();
  });
});
