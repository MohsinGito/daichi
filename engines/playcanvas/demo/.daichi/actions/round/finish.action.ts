import type { Running } from "../../scenarios/shared/harbour";

export const name = "End the loading";
export const description = "The ship leaves now, or everything is lost now.";
export const inputs = {
  how: { type: "choice", label: "How", options: ["won", "lost"], default: "won" },
};

export function run({ game }: Running, { how }: { how: "won" | "lost" }) {
  game.finish(how);
  return `Score: ${game.score}`;
}
