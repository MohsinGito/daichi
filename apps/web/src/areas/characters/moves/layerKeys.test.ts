import type { MoveFile } from "@daichi/runtime/tools/anim";
import { describe, expect, it } from "vitest";
import {
  amountAt,
  amountKeyedAt,
  bendAt,
  bendKeyedAt,
  colorAt,
  deleteLayerKey,
  keyAmount,
  keyBend,
  keyColor,
  keyLook,
  keyOrder,
  layerRows,
  lookAt,
  moveLayerKey,
  orderAt,
  unkeyLayer,
} from "./layerKeys";

const move = (): MoveFile => ({
  name: "blink",
  kind: "loop",
  fps: 30,
  length: 30,
  poses: [{ at: 0 }],
});
const PIECES = ["body", "eye", "arm"];

describe("layer keys", () => {
  it("swaps a picture from a frame on, and hides it", () => {
    let m = keyLook(move(), "eye", 10, "eye_shut");
    m = keyLook(m, "eye", 14, null);
    expect(m.looks?.eye).toEqual([
      [10, "eye_shut"],
      [14, null],
    ]);
    expect(lookAt(m, "eye", 5)).toBeUndefined();
    expect(lookAt(m, "eye", 12)).toBe("eye_shut");
    expect(lookAt(m, "eye", 20)).toBeNull();
    // Keyed again at the same frame: replaced.
    expect(keyLook(m, "eye", 10, "eye_half").looks?.eye?.[0]).toEqual([10, "eye_half"]);
  });

  it("keys a colour and blends between keys", () => {
    let m = keyColor(move(), "arm", 0, "#ffffffff");
    m = keyColor(m, "arm", 10, "#ff000080");
    expect(m.colors?.arm).toEqual([
      [0, "#ffffff"],
      [10, "#ff000080"],
    ]);
    expect(colorAt(m, "arm", 10)).toBe("#ff000080");
    expect(colorAt(m, "arm", 5)).toBe("#ff8080c0");
    expect(colorAt(m, "body", 5)).toBe("#ffffffff");
  });

  it("brings a piece forward from a frame and back to the body's order without a key", () => {
    const m = keyOrder(move(), PIECES, "body", 8, 1);
    expect(orderAt(m, PIECES, 0)).toEqual(PIECES);
    expect(orderAt(m, PIECES, 8)).toEqual(["eye", "body", "arm"]);
    const front = keyOrder(m, PIECES, "body", 8, "front");
    expect(front.order).toHaveLength(1);
    expect(orderAt(front, PIECES, 9)).toEqual(["eye", "arm", "body"]);
  });

  it("lists, slides and deletes layer keys", () => {
    let m = keyLook(move(), "eye", 10, "eye_shut");
    m = keyOrder(m, PIECES, "arm", 4, "back");
    expect(layerRows(m).map((r) => [r.piece, r.keys.map((k) => k.frame)])).toEqual([
      ["eye", [10]],
      ["", [4]],
    ]);
    m = moveLayerKey(m, { kind: "look", piece: "eye", at: 10 }, 12);
    expect(m.looks?.eye).toEqual([[12, "eye_shut"]]);
    m = deleteLayerKey(m, { kind: "look", piece: "eye", at: 12 });
    expect(m.looks).toBeUndefined();
    expect(unkeyLayer(m, "arm", 4).order).toBeUndefined();
  });

  it("keys a follow's mix and a path's position, and lists them as rows", () => {
    let m = keyAmount(move(), "follows", "grip", 0, 1);
    m = keyAmount(m, "follows", "grip", 10, 0);
    m = keyAmount(m, "paths", "spine", 5, 0.5);
    expect(m.follows?.grip).toEqual([
      [0, 1],
      [10, 0],
    ]);
    expect(amountAt(m, "follows", "grip", 5)).toBeCloseTo(0.5);
    expect(amountAt(m, "follows", "other", 5)).toBeUndefined();
    expect(amountKeyedAt(m, "paths", "spine", 5)).toBe(true);
    expect(layerRows(m).map((r) => r.id)).toEqual(["follow:grip", "path:spine"]);
    m = moveLayerKey(m, { kind: "path", piece: "spine", at: 5 }, 8);
    expect(m.paths?.spine).toEqual([[8, 0.5]]);
    m = deleteLayerKey(m, { kind: "path", piece: "spine", at: 8 });
    expect(m.paths).toBeUndefined();
    // Replacing the key at a frame.
    expect(keyAmount(m, "follows", "grip", 10, 0.25).follows?.grip?.[1]).toEqual([10, 0.25]);
  });

  it("bends a picture at frames, blending between its keys, on a row of its own", () => {
    let m = keyBend(move(), "cape", 0, [0, 0, 0, 0]);
    m = keyBend(m, "cape", 10, [10, 0, 0, -4]);
    expect(bendAt(m, "cape", 5)).toEqual([5, 0, 0, -2]);
    expect(bendAt(m, "cape", 20)).toEqual([10, 0, 0, -4]);
    expect(bendAt(m, "hat", 5)).toBeUndefined();
    expect(bendKeyedAt(m, "cape", 10)).toBe(true);
    expect(layerRows(m).map((r) => r.id)).toEqual(["bend:cape"]);
    // The cape's own layer row (looks, colours) does not count its bend keys.
    expect(unkeyLayer(m, "cape", 10)).toBe(m);
    m = moveLayerKey(m, { kind: "bend", piece: "cape", at: 10 }, 12);
    expect(m.deforms?.cape?.[1]?.[0]).toBe(12);
    m = deleteLayerKey(m, { kind: "bend", piece: "cape", at: 12 });
    m = deleteLayerKey(m, { kind: "bend", piece: "cape", at: 0 });
    expect(m.deforms).toBeUndefined();
  });
});
