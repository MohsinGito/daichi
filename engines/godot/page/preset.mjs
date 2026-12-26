// What the game's own web preset says (`export_presets.cfg`), or what Daichi takes without one.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sections, textOf, withValues, words } from "../text.mjs";
import { GAME } from "./copy.mjs";

/** Godot's own first values, and no more: what a release needs beyond them the game says itself. */
const FACTS = {
  name: '"Web"',
  platform: '"Web"',
  runnable: "true",
  export_filter: '"all_resources"',
  include_filter: '""',
  exclude_filter: '""',
};
const OPTIONS = {
  "vram_texture_compression/for_desktop": "true",
  "vram_texture_compression/for_mobile": "false",
  "variant/extensions_support": "false",
  "variant/thread_support": "false",
  "html/export_icon": "true",
  "html/custom_html_shell": '""',
  "html/head_include": '""',
  "html/canvas_resize_policy": "2",
  "html/focus_canvas_on_start": "true",
  "html/experimental_virtual_keyboard": "false",
  "progressive_web_app/enabled": "false",
};

/**
 * @typedef {{ facts: Record<string, string> & typeof FACTS, options: Record<string, string> & typeof OPTIONS }} Preset
 *   the values as Godot writes them
 */

/** @returns {Preset} */
export function webPreset() {
  const file = join(GAME, "export_presets.cfg");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const all = sections(text).map(({ tag, values }) => ({
    tag,
    has: Object.fromEntries(values.map((v) => [v.name, text.slice(v.value, v.to)])),
  }));
  const own = all.find(({ tag, has }) => /^preset\.\d+$/.test(tag) && has.platform === '"Web"');
  const options = all.find(({ tag }) => own && tag === `${own.tag}.options`);
  const facts = { ...FACTS, ...own?.has };
  // The game's numbers are JSON files. Godot leaves those out unless it is told.
  const included = (words(facts.include_filter) ?? "").split(",").map((part) => part.trim());
  if (!included.includes("*.json"))
    facts.include_filter = JSON.stringify([...included.filter(Boolean), "*.json"].join(","));
  return { facts, options: { ...OPTIONS, ...options?.has } };
}

/** Which of Godot's web players the game needs. */
export const wants = (/** @type {Preset} */ { options }) => ({
  threads: options["variant/thread_support"] === "true",
  extensions: options["variant/extensions_support"] === "true",
});

/**
 * The game's `export_presets.cfg` with this web preset in it.
 * @param {Preset} preset
 */
export function presetFile({ facts, options }) {
  const file = join(GAME, "export_presets.cfg");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const has = (text.match(/^\[preset\.\d+\]$/gm) ?? []).map((tag) => tag.slice(1, -1));
  const mine =
    has.find((tag) => textOf(text, tag, "platform") === '"Web"') ?? `preset.${has.length}`;
  return withValues(withValues(text, mine, facts), `${mine}.options`, options);
}

/**
 * What a filter of a preset takes: `*.json,levels/*`. A star goes over folders too, as Godot reads it.
 * @param {string | undefined} filter
 * @returns {(path: string) => boolean}
 */
export function matches(filter) {
  const parts = (words(filter) ?? "")
    .split(",")
    .map((part) => part.trim().replace(/^res:\/\//, ""));
  const plain = (/** @type {string} */ text) => text.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  const tests = parts
    .filter(Boolean)
    .map((part) => new RegExp(`^${plain(part).replace(/\*/g, ".*").replace(/\?/g, "[^.]")}$`, "i"));
  return (path) => tests.some((test) => test.test(path));
}
