import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Bitmap, BodyFile, Template } from "../../src/rig/index";
import { blank, rasterize, straight } from "../../src/rig/raster";
import { type Exported, type ExportOptions, exportCharacter } from "./export";
import {
  bakeMove,
  type Character,
  framePictures,
  loadCharacter,
  type MoveFile,
  outfitFromParts,
} from "./index";

const here = dirname(fileURLToPath(import.meta.url));
const template = JSON.parse(
  readFileSync(join(here, "../../../crates/engine/library/templates/blob.json"), "utf8"),
) as Template;
const slime = JSON.parse(readFileSync(join(here, "fixtures/slime.body.json"), "utf8")) as BodyFile;

function painted(x: number, y: number, w: number, h: number, rgb: number[]): Bitmap {
  const img = blank(200, 200);
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) img.data.set([...rgb, 255], (py * 200 + px) * 4);
  }
  return img;
}

const moves: MoveFile[] = [
  {
    name: "bob",
    kind: "loop",
    length: 30,
    poses: [{ at: 0 }, { at: 15, hip: { y: 12 } }],
    beats: [{ at: 15, signal: "top" }],
  },
  {
    name: "jump",
    kind: "action",
    length: 11,
    poses: [{ at: 0 }, { at: 11, hip: { y: 30 } }],
    beats: [{ at: 11, signal: "land" }],
  },
  { name: "wait", kind: "action", length: 20, poses: [{ at: 0 }, { at: 20 }] },
];

/** A slime with a face, and a knight's armour for its body. */
function character(): Character {
  const images = new Map([
    ["parts/body.png", painted(60, 80, 80, 100, [90, 200, 120])],
    ["parts/face.png", painted(80, 100, 40, 20, [20, 30, 20])],
  ]);
  const armour = new Map([["parts/knight/body.png", painted(58, 78, 84, 104, [160, 160, 170])]]);
  const { body } = outfitFromParts(slime, "knight", armour, {}, images);
  return loadCharacter({
    id: "slime",
    body,
    template,
    moves,
    images: new Map([...images, ...armour]),
  });
}

function exported(options: Partial<ExportOptions> = {}, c = character()) {
  const pictures: Bitmap[] = [];
  const made = exportCharacter(c, { fps: 30, ...options }, (picture) => pictures.push(picture));
  return { made, pictures };
}

/** A frame on a canvas of 400 × 400 with the feet at (200, 300). */
function placed(made: Exported, pictures: Bitmap[], frame: number): Bitmap {
  const out = blank(400, 400);
  const { size, at } = made.frames[frame] ?? { size: [0, 0], at: [0, 0] };
  for (let y = 0; y < size[1]; y++) {
    const from = pictures[frame]?.data.subarray(y * size[0] * 4, (y + 1) * size[0] * 4);
    out.data.set(from ?? [], ((300 + at[1] + y) * 400 + 200 + at[0]) * 4);
  }
  return out;
}

describe("a character as pictures", () => {
  it("cuts a loop before it starts again, and any other move on its last pose", () => {
    const { made } = exported();
    const { bob, jump } = made.moves;
    expect([bob?.loop, bob?.frames.length, bob?.fps]).toEqual([true, 30, 30]);
    expect([jump?.loop, jump?.frames.length, jump?.fps]).toEqual([false, 12, 30]);
    expect(bob?.beats).toEqual([{ t: 0.5, frame: 15, kind: "signal", value: "top" }]);
    expect(jump?.beats[0]?.frame).toBe(11);

    // 11 frames at 30 a second aren't a whole number of pictures at 24: it still lasts as long.
    const slower = exported({ fps: 24 }).made.moves.jump;
    expect(slower?.frames.length).toBe(10);
    expect((slower?.frames.length ?? 0) - 1).toBeCloseTo((slower?.fps ?? 0) * (11 / 30), 3);
  });

  it("shows what the app draws, wherever a picture was cut", () => {
    const c = character();
    const { made, pictures } = exported({}, c);
    const move = c.input.moves.find((m) => m.name === "jump") as MoveFile;
    const drawn = framePictures(c.built, c.poser, bakeMove(c.poser, move), [0, 6, 11], c.resolve);
    for (const at of [0, 6, 11]) {
      const whole = blank(400, 400);
      const list = drawn.get(at)?.list ?? [];
      rasterize(whole, list, { x: 0, y: 100, zoom: 1 }, { pages: c.pages });
      const frame = made.moves.jump?.frames[at] ?? -1;
      expect(placed(made, pictures, frame)).toEqual(straight(whole));
    }
  });

  it("draws a pose once, and every move in the outfits asked for", () => {
    const { made, pictures } = exported();
    expect(pictures.length).toBe(made.frames.length);
    expect(made.moves.wait?.frames.length).toBe(21);
    expect(new Set(made.moves.wait?.frames).size).toBe(1);
    const knight = made.outfits.knight?.bob ?? [];
    expect(knight.length).toBe(30);
    expect(knight.some((f) => made.moves.bob?.frames.includes(f))).toBe(false);

    const { made: one } = exported({ moves: ["jump"], outfits: [] });
    expect([Object.keys(one.moves), one.outfits]).toEqual([["jump"], {}]);
  });

  it("keeps the feet where they are at another size", () => {
    const whole = exported({ moves: ["jump"], outfits: [] }).made;
    const half = exported({ moves: ["jump"], outfits: [], scale: 0.5 }).made;
    expect(half.height).toBe(Math.round(whole.height / 2));
    for (const [i, { size, at }] of half.frames.entries()) {
      const big = whole.frames[i];
      expect(Math.abs(at[0] - (big?.at[0] ?? 0) / 2)).toBeLessThanOrEqual(1);
      expect(
        Math.abs(at[1] + size[1] - ((big?.at[1] ?? 0) + (big?.size[1] ?? 0)) / 2),
      ).toBeLessThanOrEqual(1);
    }
  });
});
