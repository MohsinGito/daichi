/**
 * The screens of the game's content files that are open now, in every engine the same: their parts
 * in the list, their outlines, clicking on them, and the layout check.
 */
import { type Content, fileOf } from "@daichi/runtime/content/content";
import type { LaidNode, Rect } from "@daichi/runtime/content/layout";
import { type LintIssue, lintLayout } from "@daichi/runtime/content/lint";
import type { Point, Screen } from "./hooks";
import type { TreeNode } from "./messages";
import { names } from "./names";

/** The id of a screen's part in the list. */
export function partId(screen: string, trail: string): string {
  return `ui:${screen}/${trail}`;
}

/** The file a part is written in: the actor's it came from, else the screen's own. */
export function partFile(content: Content, screen: string, part: LaidNode): string {
  return part.actor ? fileOf(content, "actor", part.actor) : fileOf(content, "layout", screen);
}

export function partsOf(screens: readonly Screen[], content: Content): TreeNode[] {
  return screens.flatMap((s) =>
    s.parts().map((p) => {
      const file = partFile(content, s.id, p);
      return {
        id: partId(s.id, p.trail),
        name: p.name,
        type: p.type,
        ...(p.parent !== undefined ? { parent: partId(s.id, p.parent) } : {}),
        source:
          p.pointer !== undefined
            ? { file, pointer: p.pointer }
            : { code: `repeat in ${names.toDaichi(file)}` },
        visible: p.visible,
      };
    }),
  );
}

export function rectsOf(
  screens: readonly Screen[],
  only?: readonly string[],
): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  for (const s of screens)
    for (const p of s.parts()) {
      const id = partId(s.id, p.trail);
      if (!p.visible || (only && !only.includes(id))) continue;
      const rect = s.rect(p.trail);
      if (rect) out[id] = rect;
    }
  return out;
}

export function lintOf(screens: readonly Screen[]): LintIssue[] {
  return screens.flatMap((s) =>
    lintLayout(s.parts(), s.size).map((i) => ({ ...i, node: partId(s.id, i.node) })),
  );
}

/**
 * The part under a point: the one in front that shows something. A group is only a box around
 * others, so it is given apart: whatever else is there wins.
 */
export function partAt(
  screens: readonly Screen[],
  { x, y }: Point,
): { part?: string; group?: string } {
  const out: { part?: string; group?: string } = {};
  for (const s of screens.toReversed())
    for (const p of s.parts().toReversed()) {
      const r = p.visible ? s.rect(p.trail) : undefined;
      if (!r || x < r.x || y < r.y || x > r.x + r.w || y > r.y + r.h) continue;
      if (p.type === "group" || p.type === "stack") out.group ??= partId(s.id, p.trail);
      else return { ...out, part: partId(s.id, p.trail) };
    }
  return out;
}
