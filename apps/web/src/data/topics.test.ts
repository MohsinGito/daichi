import { expect, test, vi } from "vitest";

const push = vi.hoisted(() => new Map<string, (data: unknown) => void>());
vi.mock("./core", () => ({
  core: {
    subscribe: (topic: string, listener: (data: unknown) => void) => {
      push.set(topic, listener);
      return () => push.delete(topic);
    },
  },
}));

import { pickedOf, retain, stateOf } from "./topics";

type Row = { id: string; status: string; cost: number };
const rows = (cost: number, status = "running"): Row[] => [
  { id: "a", status, cost },
  { id: "b", status: "done", cost: 1 },
];

test("a push that changes nothing keeps the same state, and still tells who listens", () => {
  const heard = vi.fn();
  retain("same", heard);
  push.get("same")?.(rows(1));
  const before = stateOf("same");
  push.get("same")?.(rows(1));
  expect(stateOf("same")).toBe(before);
  expect(heard).toHaveBeenCalledTimes(2);
});

test("a push changes only the parts that differ", () => {
  retain("part", () => {});
  push.get("part")?.(rows(1));
  const before = stateOf("part") as Row[];
  push.get("part")?.(rows(2));
  const now = stateOf("part") as Row[];
  expect(now).toEqual(rows(2));
  expect(now[0]).not.toBe(before[0]);
  expect(now[1]).toBe(before[1]);
});

test("a pick stays the same until what it takes changes", () => {
  const pick = (all: Row[]) => all.map(({ id, status }) => ({ id, status }));
  retain("pick", () => {});
  expect(pickedOf("pick", pick)).toBeUndefined();
  push.get("pick")?.(rows(1));
  const before = pickedOf("pick", pick);
  push.get("pick")?.(rows(2));
  expect(pickedOf("pick", pick)).toBe(before);
  push.get("pick")?.(rows(2, "waiting"));
  expect(pickedOf("pick", pick)).toEqual([
    { id: "a", status: "waiting" },
    { id: "b", status: "done" },
  ]);
});
