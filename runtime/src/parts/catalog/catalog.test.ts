import { describe, expect, it } from "vitest";
import { Catalog } from "./catalog";

describe("Catalog", () => {
  const catalog = new Catalog(() => ({
    products: [{ id: "starter" }, { id: "revive" }, { id: "vip" }],
    triggers: [
      { id: "a", offer: "starter", when: { level: { min: 5 } }, screen: "shop" },
      { id: "b", offer: "revive", when: "level.fail" },
      { id: "c", offer: "vip", when: "level.fail", priority: 2 },
      { id: "d", offer: "gone", when: "level.done" },
    ],
  }));

  it("offers what the event, the screen or the conditions ask for, the highest priority first", () => {
    expect(catalog.offerFor({ on: "level.fail" })?.id).toBe("vip");
    expect(catalog.offerFor({ on: "shop", level: 6 })?.id).toBe("starter");
    expect(catalog.offerFor({ on: "shop", level: 2 })).toBeUndefined();
    expect(catalog.offerFor({ on: "level.done" })).toBeUndefined();
  });
});
