interface Running {
  // biome-ignore lint/suspicious/noExplicitAny: the engine is a script tag's, without its types
  game: { runner: any; coins: any[]; start: any };
}

export const name = "The lane";
export const quickJump = true;
export const inputs = {
  found: { type: "number", label: "Coins found", default: 0 },
};

export function run({ game }: Running, _daichi: unknown, { found }: { found: number }) {
  game.runner.setLocalPosition(game.start);
  game.runner.script.runner.found = 0;
  for (const coin of game.coins) {
    coin.enabled = true;
    coin.setLocalEulerAngles(0, 0, 0);
  }
  for (const coin of game.coins.slice(0, found)) game.runner.script.runner.take(coin);
}
