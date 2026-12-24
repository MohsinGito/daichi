import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { addons } from "./contents.mjs";
import { matches } from "./preset.mjs";

test("a filter takes what Godot takes by it", () => {
  const takes = matches('"*.json, levels/*,readme.t?t"');
  expect(["a.json", "deep/er/A.JSON", "levels/1/a.bin", "readme.txt"].map(takes)).toEqual(
    Array(4).fill(true),
  );
  expect(["a.jsonx", "old/levels/1.bin", "docs/readme.txt", "readme.t.t"].map(takes)).toEqual(
    Array(4).fill(false),
  );
  expect(matches('""')("a.json")).toBe(false);
});

test("a native add-on gives the page its file for the web", () => {
  const copy = mkdtempSync(join(tmpdir(), "daichi-godot-"));
  const file = "addons/box/box.gdextension";
  mkdirSync(join(copy, "addons/box"), { recursive: true });
  const says = (text: string) => writeFileSync(join(copy, file), `[libraries]\n\n${text}\n`);
  const found = (threads: boolean) =>
    addons({ copy, files: new Map([[file, statSync(join(copy, file))]]) }, threads);
  try {
    says(
      [
        'linux.debug.x86_64 = "bin/box.so"',
        'web.debug.wasm32 = "bin/box.wasm"',
        'web.debug.threads.wasm32 = "res://addons/box/bin/box.threads.wasm"',
        'web.release.wasm32 = "bin/box.release.wasm"',
      ].join("\n"),
    );
    expect(found(false)).toEqual(["addons/box/bin/box.wasm"]);
    expect(found(true)).toEqual(["addons/box/bin/box.threads.wasm"]);
    says('linux.debug.x86_64 = "bin/box.so"');
    expect(found(false)).toEqual([]);
  } finally {
    rmSync(copy, { recursive: true });
  }
});
