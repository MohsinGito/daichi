import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, parseHex } from "./color";

describe("color", () => {
  it("reads typed codes, short or long, with or without #", () => {
    expect(parseHex("#C8443A")).toBe("#c8443a");
    expect(parseHex(" c8443a ")).toBe("#c8443a");
    expect(parseHex("#fa0")).toBe("#ffaa00");
    expect(parseHex("#c8443")).toBeNull();
    expect(parseHex("red")).toBeNull();
  });

  it("turns a colour into hue, strength and brightness", () => {
    expect(hexToHsv("#ff0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv("#00ff00")).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv("#0000ff")).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv("#000000")).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexToHsv("#ffffff")).toEqual({ h: 0, s: 0, v: 1 });
  });

  it("gives every colour back as it was", () => {
    for (const hex of ["#1a1a1a", "#c8443a", "#e8c547", "#5aa05a", "#3f7fc4", "#7b5cc4", "#f2c9a0"])
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 60, s: 1, v: 0.5 })).toBe("#808000");
  });
});
