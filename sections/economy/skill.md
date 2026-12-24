---
name: daichi-economy
description: Load when changing what players earn or spend, prices, rewards, XP or level curves, unlocks, or any balance number (enemy HP, spawn rates), or when code holds such numbers.
---

# Economy and progression

## The rule

A game's prices, rewards and curves are data files in its own source, and its code asks for each number by id. So
the Economy and Progression tabs can show and tune them.
<!-- loader -->
`daichi content add economy` copies the small part that reads them into the game's content loader (the `daichi-content`
skill).
<!-- end -->
<!-- no loader -->
Daichi has no part to copy in for this game's engine: write the files the same way (below) and read them in one small module
of the game's own. Named `economy`, with the calls you need of these, Daichi sees in JavaScript and TypeScript code
where each number is used.
<!-- end -->

```ts
import { economy } from "./content-loader/economy";   // keep the name: Daichi reads `economy.*("id")` calls
economy.reward("level.complete", { level })     // { gold: 50, xp: 120 }
economy.cost("sword.upgrade", { level })        // { gold: 340 }
economy.afford("sword.upgrade", balance, { level })
economy.curve("player-xp").at(level)            // .sum(to), .find(total), .points()
economy.unlocked("arena", { level })            // unlocksAt("level", 12) for "what's new"
economy.tune("enemy.hp", 100)                   // knob with a fallback
economy.rows("skus")                            // any other economy table
economy.onChange(() => …)                       // re-read values cached at boot
```

One or two prices can just as well be Configs (`daichi-config`), beside the numbers they belong to; these files are
for a game with something to balance. A game that already keeps its numbers in files of another shape can stay that
way; the tabs just don't show them.

## What's in the game, not the plan

The files hold only what the built game reads, and the Economy and Progression tabs show it as
the game so far. The plan's numbers stay in `docs/economy/`. Each feature adds its own currencies, rows,
unlocks and curves when it is built; rows that come from a reference game's table are mapped in its
`mapping.json` and generated with `daichi ref data`.

## Files

In a folder named `economy` anywhere in the game's source (`src/economy/`). Each JSON file holds one list named for the file. Extra columns are fine.

- `currencies.json`: `{ id, name, kind: soft|hard|energy|xp|token, start, cap }`.
- `sources.json` (earn) and `sinks.json` (spend): `{ id, name, … }` with amounts as `gives`/`costs`
  maps, a `currency` + `amount` pair, or one column per currency id. Rows with the same id add up. `curve`
  takes amounts from a curve at the level the game passes. `per` (level, session, day, action, once) and
  `times` tell the simulator how often it happens: set them.
- `unlocks.json`: `{ id, name, track, at }` (track is a progress counter the game passes: level, chapter).
- `tuning.json`: `{ id, name, value, min, max, step, unit, group }`. `sim.sessionsPerDay`,
  `sim.minutesPerSession`, `sim.levelsPerSession` set the simulated player.
- `curves/<id>.csv`: first column the level (going up), then value columns named for what they hold.

## Generated files

Files copied from a reference (`"source"` in the JSON, or listed in `.daichi/reference/<id>/mapping.json`)
are generated, so hand edits are overwritten: change the mapping's `transforms`, or make the file ours.
The user approves a before/after simulation of balance changes.

## Pages

The Economy tab's own pages cover most needs. When the user asks for a page of their own, it goes in `.daichi/sections/economy/views/<id>.html` (see the `daichi-liveops`
skill, Pages); `daichi.call` runs `.daichi/adapters/economy.ts`, and `daichi.read` reads the economy files.
