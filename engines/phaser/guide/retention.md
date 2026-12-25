```ts
let level: Level;
export async function run(game: Phaser.Game) { level = await startLevel(game, "forest-1"); }
export const bot = {
  actions: () => [{ id: "left" }, { id: "right" }, { id: "jump", best: level.nearPit() }],
  act: (id: string) => level.press(id),
  state: () => ({ done: level.won, failed: level.lost, x: level.hero.x }), // extra fields: bots spot dead ends
};
```
