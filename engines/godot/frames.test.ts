import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spriteFrames } from "./frames.mjs";

type Sheet = Parameters<typeof spriteFrames>[0];

const beat = { t: 0.0417, frame: 1, kind: "signal", value: 'says "hi"' };
const sheet: Sheet = {
  id: "wren",
  pages: [{ image: "wren.png" }, { image: "wren-2.png" }],
  // page, x, y, width, height, left, top
  frames: [
    [0, 2, 2, 10, 20, -5, -20],
    [0, 14, 2, 12, 18, -4, -21],
    [1, 2, 2, 10, 24, -5, -22],
  ],
  moves: {
    "run-fast": { fps: 24, loop: true, frames: [0, 1, 0], beats: [beat] },
    wave: { fps: 23.0769, loop: false, frames: [1], beats: [] },
  },
  outfits: { hat: { "run-fast": [2, 1, 2], wave: [1] } },
};

describe("Godot's own animations of a character's pictures", () => {
  const text = spriteFrames(sheet, "res://characters/");

  it("has every move, and every move in every outfit", () => {
    const names = [...text.matchAll(/"name": &"([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual(["run-fast", "run-fast--hat", "wave", "wave--hat"]);
    expect(text).toContain('path="res://characters/wren-2.png" id="2"');
    expect(text).toContain('"loop": false,\n"name": &"wave",\n"speed": 23.0769');
    expect(text).toContain('"loop": true,\n"name": &"run-fast",\n"speed": 24.0');
  });

  it("makes all pictures one size, with the feet in the middle", () => {
    // Godot's own rule: a picture is as large as its region and margin together, and is drawn from
    // the margin's corner.
    expect(text).toContain("region = Rect2(14, 2, 12, 18)\nmargin = Rect2(4, 1, 4, 26)");
    const pictures = ["run__fast_0", "run__fast_1", "run__fast____hat_0"];
    for (const [i, id] of pictures.entries()) {
      const [region = [], margin = []] = [...text.matchAll(/Rect2\(([^)]+)\)/g)]
        .slice(i * 2, i * 2 + 2)
        .map((m) => (m[1] ?? "").split(", ").map(Number));
      expect(text).toContain(`id="${id}"`);
      expect([(region[2] ?? 0) + (margin[2] ?? 0), (region[3] ?? 0) + (margin[3] ?? 0)]).toEqual([
        16, 44,
      ]);
      const [, , , , , left = 0, top = 0] = sheet.frames[i] ?? [];
      expect([(margin[0] ?? 0) - 8, (margin[1] ?? 0) - 22]).toEqual([left, top]);
    }
  });

  it("names a picture after the first animation that shows it", () => {
    const ids = [...text.matchAll(/sub_resource type="AtlasTexture" id="([^"]+)"/g)];
    expect(ids.map((m) => m[1])).toEqual(["run__fast_0", "run__fast_1", "run__fast____hat_0"]);
    // Another move before it leaves the names as they are.
    const bow = { fps: 24, loop: false, frames: [2], beats: [] };
    const more = { ...sheet, moves: { bow, ...sheet.moves }, outfits: {} };
    expect(spriteFrames(more, "res://")).toContain('SubResource("run__fast_1")');
  });

  it("has the beats of each move", () => {
    const line = text.split("\n").find((l) => l.startsWith('"run-fast": '));
    expect(JSON.parse(line?.slice('"run-fast": '.length) ?? "")).toEqual([beat]);
    expect(text).not.toContain('"wave": [');
  });
});

describe("the command", () => {
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "frames-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const run = () =>
    execFileSync("node", [join(import.meta.dirname, "frames.mjs"), "game/art/wren.sheet.json"], {
      cwd: dir,
      stdio: "pipe",
    });

  it("writes the animations beside the sheet, and takes them away with it", () => {
    mkdirSync(join(dir, "game/art"), { recursive: true });
    const file = join(dir, "game/art/wren.sheet.json");
    writeFileSync(file, JSON.stringify(sheet));
    expect(run).toThrow(/no project\.godot/);
    writeFileSync(join(dir, "game/project.godot"), "");
    run();
    const made = join(dir, "game/art/wren.frames.tres");
    expect(readFileSync(made, "utf8")).toBe(spriteFrames(sheet, "res://art/"));
    rmSync(file);
    run();
    expect(existsSync(made)).toBe(false);
  });
});
