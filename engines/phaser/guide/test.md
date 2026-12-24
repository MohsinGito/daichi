## Written out, in Phaser

`game` is the running `Phaser.Game`: a scene is `game.scene.getScene("Battle")`, shared values are in `game.registry`.
`settled()` sees tweens and camera fades. The game notes its sounds (`sound:coin`), scenes (`scene:Battle`) and effects by itself.

```ts
// .daichi/scenarios/gameplay/fights/boss.scenario.ts
import type Phaser from "phaser";
import type { Kit } from "../../shared/kit"; // yours: a small type of the toolkit calls you use (above)
import { startLevel } from "../../shared/start";

export const name = "Boss fight, full health";
export async function run(game: Phaser.Game, daichi: Kit) {
  await startLevel(game, "Boss", { hp: 100 });
  await daichi.settled(); // resolve once the situation is on screen and has finished coming in
}
```

### An effect on its own

```ts
// .daichi/scenarios/vfx/arts.scenario.ts
import type Phaser from "phaser";
import type { Kit } from "../shared/kit";
import { playAlone } from "../shared/vfx-stage"; // yours: empty space, hidden stand-ins, a loop

const ARTS = { "gale-slash": { name: "Gale Slash", play: "art.skill.gale-slash" } /* … */ };
export const name = "Arts";
export const inputs = {
  back: { type: "choice", label: "Background", options: ["Dark", "Light", "Checker"], default: "Dark" },
};
export async function run(game: Phaser.Game, daichi: Kit, i: { back: string }) {
  await playAlone(game, Object.values(ARTS), i);
}
export const chapters = {
  "gale-slash": { name: "Gale Slash", run: (g: Phaser.Game, m: Kit, i: { back: string }) => playAlone(g, [ARTS["gale-slash"]], i) },
};
```

### Start with, and Events

```ts
export const inputs = { hp: { type: "number", label: "Health", default: 100 } };
export async function run(game: Phaser.Game, daichi: Kit, { hp }: { hp: number }) {
  await startLevel(game, "Boss", { hp });
  await daichi.settled();
}
export const events = {
  "loot-drop": {
    name: "Drop a loot box",
    inputs: { rarity: { type: "choice", options: ["common", "rare"] } },
    run: (game: Phaser.Game, { rarity }: { rarity: string }) => dropLoot(game, rarity),
  },
};
```

### Chapters

```ts
export const name = "The Last Night";
export async function run(game: Phaser.Game, daichi: Kit) { /* the whole fight */ }
export const chapters = {
  "final-slam": {
    name: "The Warlord's final slam",
    run: async (game: Phaser.Game, daichi: Kit) => {
      const fight = await stageFight(game, { round: 9 }); // shared setup, right before it
      await fight.finalSlam();                             // the moment itself, awaited
    },
  },
};
```

### An Action

```ts
// .daichi/actions/player/give-coins.action.ts
import type Phaser from "phaser";

export const name = "Give coins";
export const description = "Adds coins to the wallet.";
export const inputs = {
  amount: { type: "number", default: 1000 },
  currency: { type: "choice", options: ["coins", "gems"] },
};
export function run(game: Phaser.Game, { amount, currency }: { amount: number; currency: string }) {
  game.registry.inc(currency, amount);
  return `${currency}: ${game.registry.get(currency)}`; // shown to the user under the button
}
```
