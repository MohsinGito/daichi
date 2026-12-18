import type { Facet } from "@/generated/Facet";
import type { ItemKind } from "@/generated/ItemKind";
import type { StudyItem } from "@/generated/StudyItem";
import { kindLabel } from "../model";

/** Tag → the values picked (any of them). */
export type Filters = Record<string, string[]>;

/** Things asked for at a time. */
export const PAGE = 300;

/** Values a tag shows before "Show all". */
export const FACET_SHOWN = 8;

/** Kinds shown as rows of text, not tiles. */
const ROWS: ItemKind[] = ["sound", "doc", "table", "timing"];

export function isRow(item: StudyItem): boolean {
  return ROWS.includes(item.kind);
}

/** The run a thing is drawn in (a kind's group). */
export function groupKey(item: StudyItem): string {
  return `${item.kind}/${item.group}`;
}

/** A folder path in a few words: its last two folders (`raw/art/UI/icons` → `UI › icons`). */
export function shortPath(path: string): string {
  return path.split("/").filter(Boolean).slice(-2).join(" › ");
}

/** A group's header: its name and, in Everything, the kind it is of. */
export function headOf(item: StudyItem, everything: boolean): { title: string; note?: string } {
  if (!item.group) return { title: everything ? kindLabel(item.kind) : "Other" };
  const title = shortPath(item.group);
  return everything ? { title, note: kindLabel(item.kind) } : { title };
}

/** What a thing drags into the chat as, if anything. */
export function dragOf(item: StudyItem, game: string): string | null {
  if (item.kind === "character") return `study:${game}/character/${item.title}`;
  if (item.kind === "table") return `study:${item.part}/table/${item.title}`;
  return item.path ? `file:${item.path}` : null;
}

/** Words that find a thing by its id (`character:Bob#2` → `Bob`, a file → its name). */
export function searchOf(id: string): string {
  const name = id.replace(/^(character|rig|table|timing):/, "").replace(/#\d+$/, "");
  return name.slice(name.lastIndexOf("/") + 1);
}

/** Picks or unpicks one value of a tag. */
export function toggle(filters: Filters, key: string, value: string): Filters {
  const on = filters[key] ?? [];
  const next = on.includes(value) ? on.filter((v) => v !== value) : [...on, value];
  const { [key]: _, ...rest } = filters;
  return next.length ? { ...rest, [key]: next } : rest;
}

export type FacetRow =
  | { type: "head"; key: string; on: number }
  | { type: "value"; key: string; value: string; count: number; on: boolean }
  | { type: "more"; key: string; all: number; open: boolean };

/**
 * The filter column, row by row: each tag's head, its values (the first few unless `open`, the
 * picked ones always) and a "Show all". A picked value the words no longer find shows with 0, so
 * it can be unpicked.
 */
export function facetRows(facets: readonly Facet[], filters: Filters, open: ReadonlySet<string>) {
  const rows: FacetRow[] = [];
  const keys = [...facets.map((f) => f.key)];
  for (const key of Object.keys(filters)) if (!keys.includes(key)) keys.push(key);
  for (const key of keys) {
    const on = filters[key] ?? [];
    const values = facets.find((f) => f.key === key)?.values ?? [];
    const all = [
      ...values,
      ...on.filter((v) => !values.some((x) => x.value === v)).map((value) => ({ value, count: 0 })),
    ];
    rows.push({ type: "head", key, on: on.length });
    all.forEach((v, i) => {
      if (i < FACET_SHOWN || open.has(key) || on.includes(v.value)) {
        rows.push({ type: "value", key, value: v.value, count: v.count, on: on.includes(v.value) });
      }
    });
    if (all.length > FACET_SHOWN)
      rows.push({ type: "more", key, all: all.length, open: open.has(key) });
  }
  return rows;
}
