import { describe, expect, it } from "vitest";
import { axesOf, groupsOf, inText, inWords, rowsOf, same, tidy, typedColor } from "./model";

describe("the inspector's values", () => {
  it("calls a value by its key in plain words", () => {
    expect(inWords("fillColor")).toBe("Fill color");
    expect(inWords("x")).toBe("X");
  });

  it("puts values under their heading, and those of one row side by side", () => {
    const groups = groupsOf(
      [
        { key: "x", label: "X", row: "Position", group: "Place", value: 1 },
        { key: "y", label: "Y", row: "Position", group: "Place", value: 2 },
        { key: "radius", value: 3 },
        { key: "angle", label: "Rotation", group: "Place", value: 0 },
      ],
      "Arc",
    );
    expect(groups.map((g) => g.title)).toEqual(["Place", "Arc"]);
    const rows = rowsOf(groups[0]?.fields ?? []);
    expect(rows.map((r) => [r.label, r.fields.length])).toEqual([
      ["Position", 2],
      ["Rotation", 1],
    ]);
  });

  it("writes values as people read them", () => {
    expect(inText(12.34567)).toBe("12.346");
    expect(inText(90, { unit: "°" })).toBe("90°");
    expect(inText(0xff8800, { kind: "color" })).toBe("#ff8800");
    expect(inText(false)).toBe("No");
    expect(inText(undefined)).toBe("—");
    expect(tidy(0.1 + 0.2)).toBe(0.3);
    expect(same(0.1 + 0.2, 0.3)).toBe(true);
  });

  it("keeps a colour as the game wrote it: a number, or CSS", () => {
    expect(typedColor("#ff0000", 0x00ff00)).toBe(0xff0000);
    expect(typedColor("red", "#00ff00")).toBe("red");
    expect(typedColor("red", 0x00ff00)).toBeUndefined();
  });

  it("has a number for each axis, and never drops one the file has", () => {
    expect(axesOf([1, 2, 3], 2, "pos")).toEqual([1, 2, 3]);
    expect(axesOf([1, 2], 3, "pos")).toEqual([1, 2, 0]);
    expect(axesOf(undefined, 3, "scale")).toEqual([1, 1, 1]);
    expect(axesOf(2, 3, "scale")).toEqual([2, 2, 2]);
    expect(axesOf(45, 1, "rot")).toEqual([45]);
    expect(axesOf(45, 3, "rot")).toEqual([0, 0, 45]);
  });
});
