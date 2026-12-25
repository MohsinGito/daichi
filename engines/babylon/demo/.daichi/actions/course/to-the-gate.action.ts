import type { Running } from "../../scenarios/shared/roller";

export const name = "Into the gate";
export const description = "Ends the course now, as if the marble had reached the gate.";

export function run({ game: { course } }: Running) {
  course.rolling = true;
  course.arrive();
  return `${course.seconds.toFixed(1)} s, ${course.taken} of ${course.total} gems`;
}
