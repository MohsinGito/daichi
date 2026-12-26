import type { Plan } from "./course";
import { burrow } from "./courses/burrow";
import { garden } from "./courses/garden";
import { windmills } from "./courses/windmills";

/** The courses, in the order one plays them. */
export const plans: readonly Plan[] = [garden, windmills, burrow];
