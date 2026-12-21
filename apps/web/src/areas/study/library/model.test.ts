import { describe, expect, it } from "vitest";
import type { Facet } from "@/generated/Facet";
import type { StudyItem } from "@/generated/StudyItem";
import { dragOf, FACET_SHOWN, facetRows, headOf, searchOf, shortPath, toggle } from "./model";

const item = (patch: Partial<StudyItem>): StudyItem => ({
  id: "x",
  kind: "art",
  part: "game-app",
  title: "x",
  group: "",
  tags: {},
  ...patch,
});

describe("shortPath and headOf", () => {
  it("keeps a folder's last two names", () => {
    expect(shortPath("raw/art/UI/icons")).toBe("UI › icons");
    expect(shortPath("shots")).toBe("shots");
  });

  it("names a group, Other when it has none, and its kind in Everything", () => {
    expect(headOf(item({ group: "raw/art/UI" }), false)).toEqual({ title: "art › UI" });
    expect(headOf(item({ group: "" }), false)).toEqual({ title: "Other" });
    expect(headOf(item({ group: "", kind: "timing" }), true)).toEqual({ title: "Timings" });
    expect(headOf(item({ group: "shots", kind: "screen" }), true)).toEqual({
      title: "shots",
      note: "Screens",
    });
  });
});

describe("dragOf", () => {
  it("drags characters and tables by name, files by path, others not at all", () => {
    expect(dragOf(item({ kind: "character", title: "Bob", path: "a/b.json" }), "g")).toBe(
      "study:g/character/Bob",
    );
    expect(dragOf(item({ kind: "table", title: "TbHat", part: "p" }), "g")).toBe(
      "study:p/table/TbHat",
    );
    expect(dragOf(item({ path: "a/b.png" }), "g")).toBe("file:a/b.png");
    expect(dragOf(item({ kind: "timing" }), "g")).toBeNull();
  });
});

describe("searchOf", () => {
  it("finds words in an id", () => {
    expect(searchOf(".daichi/reference/p/shots/01 intro.png")).toBe("01 intro.png");
    expect(searchOf("character:Bob the Great#2")).toBe("Bob the Great");
    expect(searchOf("table:p/TbHat")).toBe("TbHat");
    expect(searchOf("timing:p/video:jump")).toBe("video:jump");
    expect(searchOf("rig:p/hero_1")).toBe("hero_1");
  });
});

describe("toggle", () => {
  it("picks, unpicks, and drops a tag with nothing picked", () => {
    const once = toggle({}, "element", "Fire");
    expect(once).toEqual({ element: ["Fire"] });
    expect(toggle(once, "element", "Water")).toEqual({ element: ["Fire", "Water"] });
    expect(toggle(once, "element", "Fire")).toEqual({});
  });
});

describe("facetRows", () => {
  const many: Facet = {
    key: "folder",
    values: Array.from({ length: FACET_SHOWN + 3 }, (_, i) => ({ value: `f${i}`, count: 20 - i })),
  };
  const few: Facet = { key: "element", values: [{ value: "Fire", count: 3 }] };

  it("shows the first few values and a Show all", () => {
    const rows = facetRows([many, few], {}, new Set());
    expect(rows.filter((r) => r.type === "value" && r.key === "folder")).toHaveLength(FACET_SHOWN);
    expect(rows).toContainEqual({ type: "more", key: "folder", all: FACET_SHOWN + 3, open: false });
    expect(rows.some((r) => r.type === "more" && r.key === "element")).toBe(false);
  });

  it("shows every value when open, and a picked one past the first few", () => {
    const open = facetRows([many], {}, new Set(["folder"]));
    expect(open.filter((r) => r.type === "value")).toHaveLength(FACET_SHOWN + 3);
    const picked = facetRows([many], { folder: [`f${FACET_SHOWN + 1}`] }, new Set());
    expect(picked).toContainEqual({
      type: "value",
      key: "folder",
      value: `f${FACET_SHOWN + 1}`,
      count: 20 - FACET_SHOWN - 1,
      on: true,
    });
    expect(picked[0]).toEqual({ type: "head", key: "folder", on: 1 });
  });

  it("keeps a picked value the words no longer find, at 0", () => {
    const rows = facetRows([few], { element: ["Water"], rarity: ["Gold"] }, new Set());
    expect(rows).toContainEqual({
      type: "value",
      key: "element",
      value: "Water",
      count: 0,
      on: true,
    });
    expect(rows).toContainEqual({ type: "head", key: "rarity", on: 1 });
    expect(rows).toContainEqual({
      type: "value",
      key: "rarity",
      value: "Gold",
      count: 0,
      on: true,
    });
  });
});
