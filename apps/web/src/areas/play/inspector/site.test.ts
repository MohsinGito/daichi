import type { TreeNode } from "@daichi/kit/messages";
import { describe, expect, it } from "vitest";
import type { SiteValue } from "@/generated/SiteValue";
import {
  dragNote,
  inPlace,
  lineBeside,
  lineOf,
  nameOf,
  placeOf,
  type Site,
  whyNot,
  writableKeys,
} from "./site";

const ball: TreeNode = {
  id: "a",
  name: "Ball",
  type: "Image",
  visible: true,
  source: { code: "src/Level.ts:9:14" },
};
const value = (kind: SiteValue["kind"], text = "") => ({ kind, text }) as SiteValue;
const site = (values: Site["values"], line: string | undefined = "src/Level.ts:9:14"): Site => ({
  line,
  values,
  owner: undefined,
});
const props = {
  id: "a",
  fields: [
    { key: "x", label: "X", row: "Position", value: 1 },
    { key: "y", label: "Y", row: "Position", value: 2 },
    { key: "angle", label: "Rotation", row: "Rotation", value: 0 },
  ],
};

describe("what Daichi can write of a thing made in code", () => {
  it("calls it by its own name, without its number", () => {
    expect(nameOf(ball)).toBe("Ball");
    expect(nameOf({ ...ball, name: "Ball #2" })).toBe("Ball");
    expect(nameOf({ ...ball, name: "Ball ×3" })).toBe("Ball");
  });

  it("knows its line only when the engine gave one", () => {
    expect(lineOf(ball)).toBe("src/Level.ts:9:14");
    expect(lineBeside(ball)).toBe("Level.ts:9");
    expect(lineOf({ ...ball, source: { code: "Lagoon" } })).toBeUndefined();
    expect(lineOf({ ...ball, source: { file: "a.scene.json", pointer: "/root" } })).toBeUndefined();
  });

  it("writes plain values, constants and ones that aren't there yet, not worked out ones", () => {
    const at = site({
      x: value("computed", "i * 90"),
      y: value("literal"),
      angle: value("absent"),
    });
    expect(writableKeys(at)).toEqual(["y", "angle"]);
    expect(whyNot(at, "x")).toContain("i * 90");
    expect(whyNot(at, "y")).toBeUndefined();
    expect(whyNot(at, "depth")).toBeDefined();
    expect(writableKeys(site(undefined))).toBeUndefined();
  });

  it("writes what can be added to a part of it, by any name", () => {
    const lamp = site({ "light.*": value("absent"), "light.color": value("computed", "tint") });
    expect(whyNot(lamp, "light.range")).toBeUndefined();
    expect(whyNot(lamp, "light.color")).toContain("tint");
    expect(whyNot(lamp, "camera.fov")).toBeDefined();
  });

  it("says before a drag what can't be dragged", () => {
    const free = site({ x: value("literal"), y: value("literal"), angle: value("computed") });
    expect(dragNote(ball, free, props, "move")).toBeUndefined();
    expect(dragNote(ball, free, props, "rotate")?.says).toContain("can't be turned");
    const half = site({ x: value("computed"), y: value("literal") });
    expect(dragNote(ball, half, props, "move")?.says).toContain("only Y can be dragged");
    expect(dragNote(ball, site({}), props, "move")?.says).toContain("can't be dragged");
    expect(dragNote(ball, { ...site({}), line: undefined }, props, "move")?.says).toContain(
      "doesn't know which line",
    );
    // Nothing to say while Daichi reads the code, with the hand, and for another thing's values.
    expect(dragNote(ball, site(undefined), props, "move")).toBeUndefined();
    expect(dragNote(ball, half, props, "hand")).toBeUndefined();
    expect(dragNote({ ...ball, id: "b" }, half, props, "move")).toBeUndefined();
  });

  it("writes what the engine says can be written of a thing in one of its own files", () => {
    const player = { ...ball, source: { code: "levels/main.level#Player" } };
    expect(placeOf(player)).toBe("levels/main.level#Player");
    expect(lineOf(player)).toBeUndefined();
    expect(placeOf(ball)).toBeUndefined();
    const at = inPlace("levels/main.level#Player", [
      { key: "x", value: 4 },
      { key: "score", value: 0, fixed: "The game's code sets it" },
    ]);
    expect(writableKeys(at)).toEqual(["x"]);
    expect(whyNot(at, "score")).toBe("The game's code sets it");
    const inBox = inPlace(
      "levels/main.level#Player",
      props.fields.map((f) => ({ ...f, fixed: "Lines places it" })),
    );
    expect(dragNote(player, inBox, props, "move")?.says).toBe(
      "Lines places it, so it can't be dragged",
    );
  });
});
