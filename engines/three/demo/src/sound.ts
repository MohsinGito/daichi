/** The game's sounds: `public/sounds/<name>.wav`, one player each, started over when played again. */
const NAMES = ["pickup", "crash", "boost", "start", "win", "lose"];

const players = new Map(
  NAMES.map((name) => {
    const player = new Audio(`${import.meta.env.BASE_URL}sounds/${name}.wav`);
    player.volume = 0.5;
    return [name, player];
  }),
);

export function sound(name: string): void {
  const player = players.get(name);
  if (!player) return;
  player.currentTime = 0;
  // A browser refuses sound before the first key or tap: the game plays on without it.
  player.play().catch(() => {});
}
