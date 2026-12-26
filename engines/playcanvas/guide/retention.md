```ts
import type { Running } from "../../scenarios/shared/start"; // { app, root, game }: `game` is yours

let game: Running["game"];
export async function run(running: Running) {
  game = running.game;
  game.start({ level: 1 });
}
export const bot = {
  actions: () => [{ id: "wait" }, { id: "drop", best: game.isOverTheTower() }],
  act: (id: string) => id === "drop" && game.drop(),
  state: () => ({ done: game.phase === "won", failed: game.phase === "lost", loaded: game.loaded }), // extra fields: bots spot dead ends
};
```
