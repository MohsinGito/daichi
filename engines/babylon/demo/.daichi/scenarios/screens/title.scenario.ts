import type { Running } from "../shared/roller";

export const name = "Title";
export const description = "The name of the game, and a card for each course.";
export const run = ({ game }: Running) => game.title();
