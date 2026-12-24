import { expect, test } from "vitest";
import { listOf } from "./list";

const names = (list: ReturnType<typeof listOf>) =>
  list.map((n) => (n.parent ? `${n.parent} > ${n.name}` : n.name));

test("a thing that code made is called by its line, and a line's things are together", () => {
  const at = (line: number) => ({ source: { code: `src/scenes/Level.ts:${line}:14` } });
  const list = listOf([
    { id: "a", name: "coin", ...at(9) },
    { id: "b", name: "hero", ...at(4) },
    { id: "part", name: "hat", parent: "b", ...at(5) },
    { id: "c", name: "coin", ...at(9) },
    { id: "chest", name: "Chest", source: { file: "/src/chest.actor.json", pointer: "/root" } },
    { id: "door", name: "Door", source: { code: "scenes/room.level#Door" } },
    { id: "cube", name: "Cube" },
  ]);
  expect(names(list)).toEqual([
    "Level.ts:9 · coin ×2",
    "site:src/scenes/Level.ts:9:14 > coin #1",
    "Level.ts:4 · hero",
    "b > Level.ts:5 · hat",
    "site:src/scenes/Level.ts:9:14 > coin #2",
    "Chest",
    "Door",
    "Cube",
  ]);
  expect(list.at(-1)).toEqual({
    id: "cube",
    name: "Cube",
    type: "",
    visible: true,
    source: { code: "" },
  });
});
