/** Where the code sets the values of a thing it made, and which of them Daichi can write there. */
import type { Field } from "@daichi/kit";
import type { TreeNode } from "@daichi/kit/messages";
import type { Json } from "@daichi/runtime";
import type { SiteValue } from "@/generated/SiteValue";
import type { PlayTool } from "@/stores/play";
import type { Session } from "../link";
import { inWords } from "./model";

/** What a thing is called, whichever of its line's it is (`coin #2` is `coin`). */
export const nameOf = (node: TreeNode) => node.name.replace(/ (#|×)\d+$/, "");

/** The line of code that made it (`src/scenes/Level.ts:2:14`), when Daichi knows it. */
export function lineOf(node: TreeNode | undefined): string | undefined {
  if (!node || !("code" in node.source)) return undefined;
  return /:\d+:\d+$/.test(node.source.code) ? node.source.code : undefined;
}

/** That line as it stands beside a name (`Level.ts:2`). */
export const lineBeside = (node: TreeNode) => /[^/]+(?=:\d+$)/.exec(lineOf(node) ?? "")?.[0];

/** Its place in one of the engine's own files (`scenes/main.level#Player`), when it is from one. */
export function placeOf(node: TreeNode | undefined): string | undefined {
  if (!node || !("code" in node.source)) return undefined;
  return node.source.code.includes("#") ? node.source.code : undefined;
}

export interface Site {
  line: string | undefined;
  /** Instead of a line: the engine says itself what can be written there (`Field.fixed`). */
  place?: string | undefined;
  /** What the code says for each value; undefined while Daichi reads it. */
  values: Record<string, SiteValue | undefined> | undefined;
  /** The variable the thing is in. */
  owner: string | undefined;
}

/** What the code says for a value. `light.*` stands for all of `light` it doesn't name. */
export const valueIn = ({ values }: Site, key: string): SiteValue | undefined =>
  values?.[key] ?? values?.[key.replace(/[^.]+$/, "*")];

/** Daichi can write it: it is there as it is, or not there yet and can be added. */
const isWritable = (v: SiteValue | undefined) => !!v && v.kind !== "computed";

export const writableKeys = ({ values }: Site): string[] | undefined =>
  values && Object.keys(values).filter((key) => isWritable(values[key]));

/** Why a value can't be written, or nothing when it can. */
export function whyNot(site: Site, key: string): string | undefined {
  if (!site.values) return "Daichi is reading the code";
  const v = valueIn(site, key);
  if (isWritable(v)) return undefined;
  if (site.place) return v?.text ?? "Daichi couldn't find it in the file";
  if (!site.line) return "Daichi doesn't know which line of the code made this";
  return v ? `The code works it out: ${v.text}` : "Daichi couldn't find it in the code";
}

/** What the engine says of the values of a thing in one of its own files. */
export function inPlace(place: string, fields: readonly Field[]): Site {
  const values = Object.fromEntries(
    fields.map(({ key, fixed, value }): [string, SiteValue] => [
      key,
      { kind: fixed ? "computed" : "literal", text: fixed ?? "", value, shared: false },
    ]),
  );
  return { line: undefined, place, values, owner: undefined };
}

/** The value as the code has it, when it is a plain one. */
export const inCode = (site: Site, key: string): Json | undefined =>
  valueIn(site, key)?.value as Json | undefined;

/** What the agent is asked for values the code works out: `reasons` by the value's name. */
export function editableAsk(
  node: TreeNode,
  line: string | undefined,
  reasons: Record<string, string>,
): string {
  const lines = Object.entries(reasons).map(([key, why]) => `- ${key}: ${why}`);
  return (
    `Make ${nameOf(node)} (${node.type}${line ? `, made in ${line}` : ""}) editable by hand in Daichi's Inspector. ` +
    `These values can't be changed there now:\n${lines.join("\n")}\n` +
    "Change how the code sets them so each one is a plain value or a config Daichi can edit, " +
    "keeping how the game looks and plays the same."
  );
}

/** What each tool changes: the row of `Field` its handles are for, and how to say it. */
const DRAGS: Partial<Record<PlayTool, { row: string; is: string; so: string }>> = {
  move: { row: "Position", is: "where this is", so: "it can't be dragged" },
  rect: { row: "Position", is: "where this is", so: "it can't be dragged" },
  rotate: { row: "Rotation", is: "how this is turned", so: "it can't be turned" },
  scale: { row: "Scale", is: "how big this is", so: "it can't be sized" },
};

/** Why the current tool has no handles, or not all, on a thing that code made. */
export function dragNote(
  node: TreeNode | undefined,
  site: Site,
  fields: Session["props"],
  tool: PlayTool,
): { says: string; ask: string } | undefined {
  const drag = DRAGS[tool];
  if (!node || !("code" in node.source) || !drag || !site.values || fields?.id !== node.id)
    return undefined;
  const row = fields.fields.filter((f) => f.row === drag.row);
  const locked = row.filter((f) => whyNot(site, f.key));
  if (locked.length === 0) return undefined;
  const ask = editableAsk(
    node,
    site.line,
    Object.fromEntries(locked.map((f) => [f.key, whyNot(site, f.key) ?? ""])),
  );
  if (!site.line && !site.place)
    return { says: `Daichi doesn't know which line of the code made this, so ${drag.so}`, ask };
  if (locked.length === row.length) {
    const why = site.place && locked[0] && whyNot(site, locked[0].key);
    return { says: `${why || `The game's code works out ${drag.is}`}, so ${drag.so}`, ask };
  }
  const names = (of: typeof row) => of.map((f) => f.label ?? inWords(f.key)).join(" and ");
  const free = row.filter((f) => !locked.includes(f));
  return {
    says: `The game's code works out its ${names(locked)}; only ${names(free)} can be dragged`,
    ask,
  };
}
