import { describe, expect, it } from "vitest";
import { toPicture, trimShift } from "./paint";
import type { ScenePiece } from "./scene";

const close = (a: [number, number], b: [number, number]) => {
  expect(a[0]).toBeCloseTo(b[0], 6);
  expect(a[1]).toBeCloseTo(b[1], 6);
};

describe("toPicture", () => {
  it("maps the piece's centre and corners to its picture", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 100, y: 50, scale: 2 };
    close(toPicture(p, [40, 20], 100, 50), [20, 10]);
    close(toPicture(p, [40, 20], 60, 30), [0, 0]);
  });

  it("undoes a turn and a mirror", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 0, y: 0, rotate: 90, flip: true };
    // Turned 90°: the picture's right (+x) points down; mirrored, its left does.
    close(toPicture(p, [10, 10], 0, 5), [0, 5]);
  });

  it("undoes its own height and a lean", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 0, y: 0, scaleY: 2, shear: 45 };
    // Twice as tall, leaned 45°: the bottom right corner sits 10 down and 5 + 10 right.
    close(toPicture(p, [10, 10], 15, 10), [10, 10]);
  });
});

describe("trimShift", () => {
  it("moves the piece so what's drawn stays put", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 0, y: 0, scale: 2 };
    // The right half of a 100×50 picture: its centre was 25 picture px right of the old one.
    close(trimShift(p, [100, 50], { x: 50, y: 0, w: 50, h: 50 }), [50, 0]);
  });

  it("follows a turn and a mirror", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 0, y: 0, rotate: 90, flip: true };
    close(trimShift(p, [100, 50], { x: 50, y: 0, w: 50, h: 50 }), [0, -25]);
  });

  it("follows its own height and a lean", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 0, y: 0, scaleY: 2, shear: 45 };
    // The bottom half: its centre was 2.5 picture px (5 canvas px) down, so the lean moves it 5 right.
    close(trimShift(p, [10, 10], { x: 0, y: 5, w: 10, h: 5 }), [5, 5]);
  });

  it("is still for the whole picture", () => {
    const p: ScenePiece = { name: "arm", image: "a.png", x: 3, y: 4, rotate: 30 };
    close(trimShift(p, [80, 60], { x: 0, y: 0, w: 80, h: 60 }), [0, 0]);
  });
});
