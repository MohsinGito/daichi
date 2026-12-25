export const name = "Take a coin";

// biome-ignore lint/suspicious/noExplicitAny: the engine is a script tag's, without its types
export function run({ game }: { game: { runner: any; coins: any[] } }) {
  const next = game.coins.find((coin) => coin.enabled);
  if (!next) return "No coin is left";
  game.runner.script.runner.take(next);
  return `Coins found: ${game.runner.script.runner.found}`;
}
