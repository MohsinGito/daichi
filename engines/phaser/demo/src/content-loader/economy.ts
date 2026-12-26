// @ts-nocheck
// Part of this game's content loader (`daichi content update` brings a newer copy).
/**
 * This game's economy: what things give, what they cost and what opens when, kept as data files a
 * person can balance without touching code. They live in a folder named `economy` anywhere in the
 * game's source: `currencies.json`, `sources.json`, `sinks.json`, `unlocks.json`, `tuning.json`,
 * tables as `<name>.csv`, and curves as `curves/<id>.csv`.
 *
 * ```ts
 * import { economy } from "./content-loader/economy";
 * add(economy.reward("level.complete", { level }));          // { gold: 50, xp: 120 }
 * if (economy.afford("upgrade.sword", wallet, { level })) pay(economy.cost("upgrade.sword", { level }));
 * const hp = 100 + economy.curve("player-hp").at(level);
 * if (economy.unlocked("shop", { level })) showShop();
 * ```
 */
import { built, byName, keepCurrent, warner } from "./content/dev";
import type { Json } from "./content/json";
import { Economy } from "./parts/economy/economy";

export type { Amounts, Currency, Unlock } from "./parts/economy/economy";

const lists = import.meta.glob<Json>(
  [
    "/**/economy/{currencies,sources,sinks,unlocks,tuning}.json",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { eager: true, import: "default" },
);
const tables = import.meta.glob<string>(
  [
    "/**/economy/*.csv",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { eager: true, import: "default", query: "?raw" },
);
const curves = import.meta.glob<string>(
  [
    "/**/economy/curves/*.csv",
    "!**/node_modules/**",
    "!**/dist/**",
    "!**/public/**",
    "!**/docs/**",
    "!**/.daichi/**",
  ],
  { eager: true, import: "default", query: "?raw" },
);

export const economy = new Economy(
  () => ({ ...byName(lists), ...byName(tables) }),
  () => byName(curves),
  warner("economy"),
);

for (const files of [lists, tables, curves]) keepCurrent(files, () => economy.reload());
built({ kind: "part", id: "economy", object: economy });
