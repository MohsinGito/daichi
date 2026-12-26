export const name = "Swim laps";
export const inputs = {
  laps: { type: "number", label: "Laps", default: 5 },
};

export function run(
  { game }: { game: { laps: number; swim(laps: number): void } },
  { laps }: { laps: number },
) {
  game.swim(game.laps + laps);
  return `Laps: ${game.laps}`;
}
