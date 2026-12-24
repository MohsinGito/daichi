interface Running {
  game: { hero: { reset(): void; pop(): void; popped: number } };
}

export const name = "The bubbles";
export const quickJump = true;
export const inputs = {
  popped: { type: "number", label: "Popped", default: 0 },
};

export function run({ game: { hero } }: Running, _daichi: unknown, { popped }: { popped: number }) {
  hero.reset();
  for (let i = 0; i < popped; i++) hero.pop();
}
