import { describe, expect, it } from "vitest";
import { mergeInstance, resolveValue, revertOps, setOverrideOps } from "./actorOverrides";
import type { JsonObject } from "./json";

describe("actor overrides", () => {
  const root: JsonObject = {
    type: "sprite",
    image: "hero.png",
    tint: "blue",
    transform: { pos: [1, 2], rot: 10 },
  };
  const lookup = (ref: string) => (ref === "hero" ? root : undefined);

  it("walks instance → actor → default", () => {
    const inst: JsonObject = {
      actor: "hero",
      override: ["tint"],
      tint: "gold",
      transform: { pos: [9, 9] },
    };
    expect(resolveValue(inst, "tint", lookup)).toBe("gold");
    // Not in `override`: the actor's, even though the instance has a stale value.
    expect(resolveValue(inst, "pos", lookup)).toEqual([1, 2]);
    expect(resolveValue(inst, "scale", lookup)).toBeUndefined();
    // Without `override`, what the instance sets is its own.
    expect(resolveValue({ actor: "hero", transform: { pos: [9, 9] } }, "pos", lookup)).toEqual([
      9, 9,
    ]);

    const m = mergeInstance(inst, root, lookup);
    expect(m.outer.transform).toEqual({ pos: [1, 2], rot: 10 });
    expect(m.inner).toEqual({ type: "sprite", image: "hero.png", tint: "gold" });
  });

  it("makes set and revert one patch each", () => {
    const inst: JsonObject = { actor: "hero", transform: { pos: [9, 9] } };
    expect(setOverrideOps("/root/children/0", inst, "tint", "red")).toEqual([
      { op: "add", path: "/root/children/0/override", value: ["pos", "tint"] },
      { op: "add", path: "/root/children/0/tint", value: "red" },
    ]);
    const own: JsonObject = { actor: "hero", override: ["pos"], transform: { pos: [9, 9] } };
    expect(revertOps("/x", own, "pos")).toEqual([
      { op: "add", path: "/x/override", value: [] },
      { op: "remove", path: "/x/transform" },
    ]);
  });
});
