/** The one inspector's values: how each is called, grouped and written as text. */
import type { Field } from "@daichi/kit";
import type { Json } from "@daichi/runtime";
import type { ReactNode } from "react";
import type { MenuItem } from "@/kit";

/** One value in the inspector, wherever it comes from: the running game, a content file, code. */
export interface Shown extends Omit<Field, "value" | "options"> {
  value: Json | undefined;
  /** What it is where its value doesn't say, because there may be none yet. */
  as?: "number" | "text" | "switch";
  /** The only values it can have; "" is none. */
  options?: { value: string; label: string }[];
  /** Writes what the user typed. Without it the value is text. */
  write?: ((value: Json) => void) | undefined;
  /** Why it can't be typed here, and ways out of that. */
  why?: string | undefined;
  ways?: MenuItem[] | undefined;
  /** Something about it now that the user should know, beside it. */
  flag?: string | undefined;
  /** Bold: this copy's own, not the one it is made after. */
  own?: boolean;
  /** Buttons at the end of its row, and a line under it. */
  actions?: ReactNode;
  below?: ReactNode;
}

export interface Group {
  title: string;
  fields: Shown[];
  /** Buttons beside the heading. */
  actions?: ReactNode;
  /** A line under its values. */
  below?: ReactNode;
}

/** `fillColor` → `Fill color`. */
export function inWords(key: string): string {
  const s = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Values under their headings, in the order they come; `other` for those without one. */
export function groupsOf(fields: readonly Shown[], other: string): Group[] {
  const groups = new Map<string, Shown[]>();
  for (const f of fields) {
    const title = f.group ?? other;
    groups.set(title, [...(groups.get(title) ?? []), f]);
  }
  return [...groups].map(([title, of]) => ({ title, fields: of }));
}

/** Values that share a row, side by side. */
export function rowsOf(fields: readonly Shown[]): { label: string; fields: Shown[] }[] {
  const rows: { label: string; fields: Shown[] }[] = [];
  for (const f of fields) {
    const last = rows.at(-1);
    if (f.row && last?.label === f.row) last.fields.push(f);
    else rows.push({ label: f.row ?? f.label ?? inWords(f.key), fields: [f] });
  }
  return rows;
}

/** A number without the noise of the game's arithmetic. */
export const tidy = (v: number): number => Math.round(v * 1000) / 1000;

/** A colour as CSS writes it. */
export const cssColor = (v: Json | undefined): string =>
  typeof v === "number" ? `#${v.toString(16).padStart(6, "0")}` : String(v ?? "");

/** What the user typed for a colour, as the value was: a number, or as CSS writes it. */
export function typedColor(typed: string, was: Json | undefined): Json | undefined {
  if (typeof was === "string") return typed;
  const n = Number.parseInt(typed.replace(/^(0x|#)/i, ""), 16);
  return Number.isFinite(n) ? n : undefined;
}

export function inText(v: Json | undefined, { kind, unit }: Pick<Field, "kind" | "unit"> = {}) {
  if (v === undefined || v === null || v === "") return "—";
  if (kind === "color") return cssColor(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  const said = typeof v === "number" ? tidy(v) : typeof v === "string" ? v : JSON.stringify(v);
  return `${said}${unit ?? ""}`;
}

/** Two values are the same to the eye. */
export function same(a: Json | undefined, b: Json | undefined): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * A place, a turn or a size as its file writes it, with a number for each axis: as many as the
 * game has, or as the file has. One number is a turn about the last axis, and a size on all.
 */
export function axesOf(v: Json | undefined, axes: number, what: "pos" | "rot" | "scale"): number[] {
  const list = Array.isArray(v) ? v : [];
  const fill = what === "scale" ? (typeof v === "number" ? v : 1) : 0;
  const out = Array.from({ length: Math.max(axes, list.length) }, (_, i) => {
    const at = list[i];
    return typeof at === "number" ? at : fill;
  });
  if (what === "rot" && typeof v === "number") out[out.length - 1] = v;
  return out;
}
