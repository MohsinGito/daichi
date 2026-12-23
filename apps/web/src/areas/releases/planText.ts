import type { Board } from "@/generated/Board";
import type { BoardItem } from "@/generated/BoardItem";
import { type PlanStory, writtenParts } from "./visuals";

/**
 * A task's plan page (`PlanPage`) as one markdown doc, to save a copy of: the page its agent wrote
 * (`page`), or the story told from the sub-plan, with the board items it shows as their pictures
 * and words. Pictures are named from the project's root (`/…`).
 */
export function planText(
  title: string,
  board: Board,
  page: string | undefined,
  story: PlanStory,
): string {
  const show = (item: BoardItem) => itemText(board, item);
  const parts =
    page !== undefined
      ? writtenParts(page).map((p) => {
          if ("text" in p) return p.text.trim();
          const item = board.items.find((i) => i.id === p.id);
          return item ? show(p.caption ? { ...item, title: p.caption } : item) : "";
        })
      : [
          story.title && `**${story.title}**`,
          ...story.says.map(show),
          ...story.steps.flatMap((s) => [show(s.item), ...s.questions.map(show)]),
          ...(story.calls.length ? ["## Your call", ...story.calls.map(show)] : []),
          ...(story.yours.length ? ["## Your notes", ...story.yours.map(show)] : []),
        ];
  return [`# ${title}`, ...parts].filter(Boolean).join("\n\n");
}

/** One board item as markdown: its name, its picture and its words. */
function itemText(board: Board, item: BoardItem): string {
  const lines: (string | undefined)[] = [];
  const name = item.title ?? item.shows;
  if (name) lines.push(`**${name}**`);
  if (item.type !== "voice" && item.src) lines.push(picture(board, item.src, name));
  lines.push(item.text);
  for (const [n, p] of (item.panels ?? []).entries()) {
    lines.push(
      `**${n + 1}. ${p.title}**${p.secs ? ` (${p.secs} s)` : ""}`,
      picture(board, p.picture, p.title),
      [p.does && p.does !== "wait" && `*Player: ${p.does}.*`, p.sees].filter(Boolean).join(" "),
    );
  }
  for (const o of item.options ?? []) {
    lines.push(
      `**${o.title}**${item.answer === o.title ? " (picked)" : ""}`,
      picture(board, o.picture, o.title),
      (o.lines ?? []).map((l) => `- ${l}`).join("\n"),
    );
  }
  if (item.type === "question") {
    if (item.answer) lines.push(`Answer: ${item.answer}`);
    else lines.push((item.answers ?? []).map((a) => `- ${a}`).join("\n"));
  }
  return lines.filter(Boolean).join("\n\n");
}

/** A picture on the board, by its item's id or its file. */
function picture(board: Board, of: string | undefined, name = ""): string | undefined {
  const item = board.items.find((i) => i.id === of);
  const src = item ? item.src : of;
  return src && `![${name.replace(/[[\]]/g, "")}](</${board.dir}/${src}>)`;
}
