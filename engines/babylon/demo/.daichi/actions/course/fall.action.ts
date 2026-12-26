import type { Running } from "../../scenarios/shared/roller";

export const name = "Fall off";
export const description = "The marble falls and comes back at the last flag.";

export function run({ game: { course } }: Running) {
  course.fall();
  return `Falls: ${course.falls}`;
}
