/** Puts what a game and Daichi said into words that stay the same from run to run. */

import type { TreeNode } from "@daichi/kit/messages";
import type { Rect } from "@daichi/runtime";
import type { LinkSession } from "../../apps/web/src/generated/LinkSession";
import type { Game } from "./game.ts";

/** Where a node came from. Lines of the loader Daichi copies in are left out: they move with it. */
function sourceOf(source: TreeNode["source"]): string {
  if ("file" in source) return `${source.file}#${source.pointer}`;
  return source.code.replace(/^(.*content-loader\/[^:]+)(:\d+)+$/, "$1");
}

/** `x,y wxh` in whole pixels. */
export function box(r: Rect | undefined): string {
  if (!r) return "";
  const [x, y, w, h] = [r.x, r.y, r.w, r.h].map(Math.round);
  return `${x},${y} ${w}x${h}`;
}

export function nodesOf(s: LinkSession | undefined): TreeNode[] {
  return (s?.tree ?? []) as unknown as TreeNode[];
}

export function rectOf(s: LinkSession | undefined, id: string): Rect | undefined {
  return s?.rects[id] as unknown as Rect | undefined;
}

/**
 * The game's things, one line each, children under their parent. With an earlier look at them
 * (`before`), a thing whose outline changed since "moves", and has no numbers to compare.
 */
export function things(s: LinkSession | undefined, before = s): string[] {
  const nodes = nodesOf(s);
  const depth = (n: TreeNode): number => {
    const parent = nodes.find((p) => p.id === n.parent);
    return parent ? depth(parent) + 1 : 0;
  };
  return nodes.map((n) => {
    const outline = box(rectOf(s, n.id)) || "no outline";
    const moves = outline !== (box(rectOf(before, n.id)) || "no outline");
    return `${"  ".repeat(depth(n))}${n.name} | ${n.type} | ${sourceOf(n.source)} | ${!n.visible ? "hidden" : moves ? "moves" : outline}`;
  });
}

/** How many things, by type and where they come from. */
export function count(s: LinkSession | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of nodesOf(s)) {
    const from = "file" in n.source ? "file" : "code";
    const key = `${n.type} from ${from}`;
    out[key] = (out[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** A text without this run's folder, ports and times. */
export function plain(game: Game, text: string): string {
  return text
    .replaceAll(game.dir, "<game>")
    .replace(/(localhost:|127\.0\.0\.1:|serve(?:-folder)?\.m?js (?:\. )?)\d+/g, "$1<port>")
    .replace(/[?&][tv]=[\w.]+/g, "");
}

/** The name in a PNG, MP4 or WebM file's first bytes, and a PNG's size. */
export function pictureKind(bytes: Buffer): string {
  if (bytes.subarray(1, 4).toString() === "PNG")
    return `PNG ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
  if (bytes.subarray(4, 8).toString() === "ftyp") return "MP4";
  return bytes.readUInt32BE(0) === 0x1a45dfa3 ? "WebM" : "unknown";
}
