interface Pond {
  swim(laps: number): void;
}

export const name = "The pond";
export const quickJump = true;
export const inputs = {
  laps: { type: "number", label: "Laps", default: 2 },
};

export function run({ game }: { game: Pond }, _daichi: unknown, { laps }: { laps: number }) {
  game.swim(laps);
}
