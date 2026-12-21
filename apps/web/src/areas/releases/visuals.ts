import type { Board } from "@/generated/Board";
import type { BoardItem } from "@/generated/BoardItem";
import type { Task } from "@/generated/Task";
import { itemSize, membersOf, type PlacedItem } from "./plan";

/** A picture of what a task makes: a plan-board item, or the built screen's thumbnail. */
export type Visual = {
  key: string;
  title: string;
  from: "board" | "game";
  /** Project-relative file. */
  path: string;
  item?: BoardItem;
};

const PICTURE_TYPES = new Set(["mockup", "image", "sketch"]);
const REF = /\b(?:ui|scene|actor|component):[a-z0-9][\w./-]*(?:@[\w-]+)?/g;

const base = (ref: string) => ref.split("@")[0] ?? ref;

/** Content refs named in some text (`ui:dialogue@long`), in order, once each. */
export function refsIn(text: string): string[] {
  return [...new Set(text.match(REF) ?? [])];
}

function boardVisual(board: Board, item: BoardItem): Visual | null {
  if (!item.src || !PICTURE_TYPES.has(item.type)) return null;
  return {
    key: `board:${item.id}`,
    title: item.title ?? item.shows ?? item.id,
    from: "board",
    path: `${board.dir}/${item.src}`,
    item,
  };
}

/** The built screen's thumbnail for a `ui:` ref: its own state, else `default`, else any. */
export function gameVisual(
  ref: string,
  shots: Record<string, number | undefined>,
  dir: string,
): Visual | null {
  if (!ref.startsWith("ui:")) return null;
  const [id, state] = ref.slice(3).split("@");
  const keys = Object.keys(shots);
  const key =
    (state && keys.find((k) => k.startsWith(`${id}@${state}.`))) ||
    keys.find((k) => k.startsWith(`${id}@default.`)) ||
    keys.find((k) => k.startsWith(`${id}@`));
  if (!key) return null;
  return { key: `game:${key}`, title: ref, from: "game", path: `${dir}/${key}.png` };
}

/**
 * A task's pictures, for the top of its panel and beside each checklist item. Pictures live once
 * on the plan board: the task's `from:` items, and items whose `shows` is a ref the task names.
 * Once the task is built, a ref's built screen comes before its plan picture.
 */
export function taskVisuals(
  task: Task,
  board: Board | undefined,
  thumbs: { shots: Record<string, number | undefined>; dir: string } | undefined,
): { top: Visual[]; items: (Visual | null)[] } {
  const items = board?.items ?? [];
  const built = task.status === "review" || task.status === "done";
  const fromIds = new Set(task.from);
  const forRef = (ref: string): Visual | null => {
    const shown = items
      .filter((i) => i.shows && base(i.shows) === base(ref))
      .sort((a, b) => Number(fromIds.has(b.id)) - Number(fromIds.has(a.id)));
    const plan = board ? shown.map((i) => boardVisual(board, i)).find(Boolean) : null;
    const game = thumbs ? gameVisual(ref, thumbs.shots, thumbs.dir) : null;
    return (built ? (game ?? plan) : (plan ?? game)) ?? null;
  };
  const first = (refs: string[]) => refs.map(forRef).find(Boolean) ?? null;

  const perItem = task.checklist.map((c) => first(refsIn(`${c.text} ${c.doneWhen ?? ""}`)));
  const fromItems = board
    ? task.from.flatMap((id) => {
        const item = items.find((i) => i.id === id);
        const v = item ? boardVisual(board, item) : null;
        if (!v) return [];
        // Built: the screen it pictures, as the game shows it now.
        return [(built && item?.shows ? forRef(item.shows) : null) ?? v];
      })
    : [];
  const touched = task.touches.map(forRef);
  const top: Visual[] = [];
  for (const v of [...fromItems, ...perItem, ...touched]) {
    if (v && !top.some((t) => t.key === v.key)) top.push(v);
  }
  return { top, items: perItem };
}

/**
 * A task's sub-plan: the part of the plan board it's made from, as its own small board. Its
 * `from:` items; a group among them brings everything whose middle lies inside it (as `daichi
 * board status` reads groups); then the questions about those and the arrows between them. Items
 * keep their places, so it reads as that corner of the main board. Empty when the task names
 * nothing on the board.
 */
export function subPlan(board: Board | undefined, from: readonly string[]): BoardItem[] {
  const items = board?.items ?? [];
  const ids = new Set(from.filter((id) => items.some((i) => i.id === id)));
  if (ids.size === 0) return [];
  const placed: PlacedItem[] = items.flatMap((item) => {
    if (item.type === "arrow" || !item.at) return [];
    const [w, h] = itemSize(item);
    return [{ item, x: item.at[0], y: item.at[1], w, h }];
  });
  for (const g of placed) {
    if (g.item.type !== "group" || !ids.has(g.item.id)) continue;
    for (const p of membersOf(placed, g)) ids.add(p.item.id);
  }
  for (const i of items) {
    if (i.type === "question" && i.about && ids.has(i.about)) ids.add(i.id);
  }
  for (const i of items) {
    if (i.type === "arrow" && i.from && i.to && ids.has(i.from) && ids.has(i.to)) ids.add(i.id);
  }
  return items.filter((i) => ids.has(i.id));
}

/** One thing to see on a task's plan page, with what's asked about it. */
export interface PlanStep {
  item: BoardItem;
  /** The questions pinned to it. */
  questions: BoardItem[];
  /** The words on the arrow from it to the next step, when one joins them. */
  next?: string;
}

/**
 * A task's sub-plan told as a page: what the agent says gets done, the things to see in the
 * order the player meets them, and what's the user's to decide.
 */
export interface PlanStory {
  /** What it makes: the title of the group the task names. */
  title: string;
  /** The agent's notes. */
  says: BoardItem[];
  steps: PlanStep[];
  /** Choices to make: compares, and questions about nothing shown as a step. */
  calls: BoardItem[];
  /** The user's own notes and voice notes (their comments on the task). */
  yours: BoardItem[];
}

export const STEP_TYPES = new Set(["mockup", "image", "sketch", "clip", "storyboard", "card"]);
/** Items this close in height read as one row, left to right. */
const ROW = 300;

/** Reading order: rows top to bottom, each left to right; unplaced items last, as they came. */
function inReadingOrder(items: BoardItem[]): BoardItem[] {
  const row = (i: BoardItem) => (i.at ? Math.round(i.at[1] / ROW) : Number.POSITIVE_INFINITY);
  return items
    .map((item, n) => ({ item, n }))
    .sort((a, b) => {
      const byRow = row(a.item) - row(b.item);
      if (byRow) return byRow;
      const byX = (a.item.at?.[0] ?? 0) - (b.item.at?.[0] ?? 0);
      return byX || a.n - b.n;
    })
    .map((x) => x.item);
}

/**
 * The sub-plan (`subPlan`) as a page. Steps follow the arrows between them (what an arrow points
 * at comes after what it leaves), and read left to right, top to bottom where no arrow says.
 */
export function planStory(items: readonly BoardItem[], from: readonly string[]): PlanStory {
  const seen = inReadingOrder(items.filter((i) => STEP_TYPES.has(i.type)));
  const ids = new Set(seen.map((i) => i.id));
  const arrows = items.filter(
    (i) => i.type === "arrow" && i.from && i.to && ids.has(i.from) && ids.has(i.to),
  );
  const ordered: BoardItem[] = [];
  const left = [...seen];
  for (let first = left[0]; first; first = left[0]) {
    // The next in reading order, after whatever still points at it (a loop: itself).
    let pick = first;
    const walked = new Set<string>();
    for (;;) {
      walked.add(pick.id);
      const at = pick.id;
      const before = left.find(
        (i) => i.id !== at && arrows.some((a) => a.from === i.id && a.to === at),
      );
      if (!before) break;
      if (walked.has(before.id)) {
        pick = first;
        break;
      }
      pick = before;
    }
    ordered.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  const questions = items.filter((i) => i.type === "question");
  const steps = ordered.map((item, n): PlanStep => {
    const after = ordered[n + 1];
    const arrow = after && arrows.find((a) => a.from === item.id && a.to === after.id);
    const next = arrow?.label ?? arrow?.relation;
    return {
      item,
      questions: questions.filter((q) => q.about === item.id),
      ...(next ? { next } : {}),
    };
  });
  const words = inReadingOrder(
    items.filter((i) => i.type === "note" || i.type === "text" || i.type === "voice"),
  );
  return {
    title: items
      .filter((i) => i.type === "group" && from.includes(i.id) && i.title)
      .map((i) => i.title)
      .join(" · "),
    says: words.filter((i) => i.by === "agent" && i.type !== "voice"),
    steps,
    calls: inReadingOrder(
      items.filter(
        (i) => i.type === "compare" || (i.type === "question" && !(i.about && ids.has(i.about))),
      ),
    ),
    yours: words.filter((i) => i.by !== "agent" || i.type === "voice"),
  };
}

/** A line that is only `![caption](board:<item id>)`: that plan board item, drawn on the page. */
const EMBED = /^!\[([^\]]*)\]\(board:([^)\s]+)\)\s*$/;

/** `key`: the line it starts on, so React keeps each part apart. */
export type Part = { key: string } & ({ text: string } | { id: string; caption: string });

/** The written page cut into its words and the board items it shows, in order. */
export function writtenParts(text: string): Part[] {
  const parts: Part[] = [];
  let words: string[] = [];
  let from = 0;
  const flush = (next: number) => {
    if (words.join("").trim()) parts.push({ key: `w${from}`, text: words.join("\n") });
    words = [];
    from = next;
  };
  for (const [n, line] of text.split("\n").entries()) {
    const m = EMBED.exec(line.trim());
    if (!m) {
      words.push(line);
      continue;
    }
    flush(n + 1);
    parts.push({ key: `i${n}`, id: m[2] ?? "", caption: m[1] ?? "" });
  }
  flush(0);
  return parts;
}
