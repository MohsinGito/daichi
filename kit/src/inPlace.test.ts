import { expect, test } from "vitest";
import { putInto } from "./inPlace";

test("new numbers go into the objects the game holds", () => {
  const file = { values: { run: { speed: 240, old: 1 }, steps: [1, 2, 3], mode: "a" } };
  const { values } = file;
  const { run, steps } = values;
  const now = { values: { run: { speed: 300 }, steps: [4, 5], mode: { name: "b" } } };
  putInto(file, now);
  expect(file).toEqual(now);
  expect(file.values).toBe(values);
  expect(values.run).toBe(run);
  expect(values.steps).toBe(steps);
  // What the game does to its own isn't in Daichi's.
  (values as unknown as (typeof now)["values"]).mode.name = "c";
  expect(now.values.mode.name).toBe("b");
});
