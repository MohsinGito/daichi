// Writes values into a scene file, as Daichi's `write` command (`engine.json`): it gets what is in
// the file, the path of the node, and what `host/values.gd` says of the values (`written`). It
// changes those lines and no other letter, as Godot's editor would write them.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { fields, sections, words } from "./text.mjs";

/**
 * The path of a node from the scene's root, as Godot writes it: `Panel/Score`, `.` for the root.
 * @param {string} tag
 */
export function placeOf(tag) {
  const { name, parent } = fields(tag);
  const above = words(parent);
  if (above === undefined) return ".";
  return above === "." ? (words(name) ?? "") : `${above}/${words(name)}`;
}

/**
 * @param {string} text the scene file
 * @param {string} place the node's path in it
 * @param {{ values: [name: string, text: string | null][], order: string[] }} change null takes a
 *   line away; `order` is the one Godot keeps
 */
export function written(text, place, { values, order }) {
  let out = text;
  for (const [name, value] of values) {
    const node = sections(out).find(({ tag }) => tag.startsWith("node ") && placeOf(tag) === place);
    if (!node) throw new Error(`there is no ${place} in it any more`);
    const old = node.values.find((v) => v.name === name);
    if (old && value !== null) out = out.slice(0, old.value) + value + out.slice(old.to);
    else if (old) out = out.slice(0, old.from) + out.slice(old.to).replace(/^\r?\n/, "");
    else if (value !== null) {
      const rank = (/** @type {string} */ of) =>
        order.includes(of) ? order.indexOf(of) : order.length;
      const before = node.values.filter((v) => rank(v.name) <= rank(name)).at(-1);
      const at = before?.to ?? node.from + node.tag.length + 2;
      out = `${out.slice(0, at)}\n${name} = ${value}${out.slice(at)}`;
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { text, place, change } = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(written(text, place, change));
}
