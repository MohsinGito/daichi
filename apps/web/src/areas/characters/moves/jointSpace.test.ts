import { type BodyFile, buildBody, CH, CHANNELS, Rig } from "@daichi/runtime/rig";
import { describe, expect, it } from "vitest";
import { fromWorld, keepChildren, worldValues } from "./jointSpace";
import type { KeyedChannel } from "./keying";

const body: BodyFile = {
  template: "humanoid",
  canvas: [200, 200],
  joints: [
    { name: "hip", at: [100, 100] },
    { name: "arm", parent: "hip", at: [100, 60] },
    { name: "hand", parent: "arm", at: [140, 60], tip: [170, 60] },
  ],
  pieces: [],
};

const rigged = () => {
  const built = buildBody(body);
  const rig = new Rig(built.rig);
  rig.update(0, "off");
  const valuesOf = (name: string) => {
    const i = built.joint(name);
    if (i < 0) return null;
    const at = (c: KeyedChannel) => rig.local[i * CHANNELS + CH[c]] ?? 0;
    return {
      rotate: at("rotate"),
      x: at("x"),
      y: at("y"),
      scaleX: at("scaleX"),
      scaleY: at("scaleY"),
      shearX: at("shearX"),
      shearY: at("shearY"),
    };
  };
  return { built, rig, valuesOf };
};

/** The rig with local values set, posed again. */
const apply = (
  rig: Rig,
  built: ReturnType<typeof buildBody>,
  edits: ReturnType<typeof keepChildren>,
) => {
  for (const e of edits)
    for (const [ch, v] of Object.entries(e.want) as [KeyedChannel, number][])
      rig.local[built.joint(e.joint) * CHANNELS + CH[ch]] = v;
  rig.update(0, "off");
};

describe("joint space", () => {
  it("stage numbers turn back into the same local ones", () => {
    const { built, rig, valuesOf } = rigged();
    const hand = built.joint("hand");
    const now = worldValues(rig, hand);
    const v = valuesOf("hand");
    if (!v) throw new Error("no hand");
    const same = fromWorld(rig, hand, v, now);
    expect(same.rotate).toBeCloseTo(v.rotate, 0);
    expect(same.x).toBeCloseTo(v.x, 0);
    const moved = fromWorld(rig, hand, v, { x: now.x + 10 });
    apply(rig, built, [{ joint: "hand", want: moved }]);
    expect(rig.origin(hand)[0]).toBeCloseTo(now.x + 10, 0);
  });

  it("children stay where they are when their parent turns", () => {
    const { built, rig, valuesOf } = rigged();
    const hand = built.joint("hand");
    const before = [...rig.origin(hand), rig.angle(hand)];
    const turn = [{ joint: "arm", want: { rotate: (valuesOf("arm")?.rotate ?? 0) + 40 } }];
    const kept = keepChildren(rig, turn, valuesOf);
    expect(kept.map((e) => e.joint)).toEqual(["hand"]);
    apply(rig, built, [...turn, ...kept]);
    const after = [...rig.origin(hand), rig.angle(hand)];
    after.forEach((v, k) => {
      expect(v).toBeCloseTo(before[k] ?? 0, 0);
    });
  });
});
