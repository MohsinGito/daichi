import type { Running } from "../../scenarios/shared/roller";

export const name = "Take gems";
export const description = "Takes gems at once, as if the marble had touched them.";
export const inputs = {
  amount: { type: "number", label: "How many", default: 3 },
};

export function run({ game: { course } }: Running, { amount }: { amount: number }) {
  for (const gem of course.gems.slice(0, amount)) course.take(gem);
  return `Gems: ${course.taken} of ${course.total}`;
}
