---
name: daichi-retention
description: Load when marking a new player's steps or levels in game code, adding a level or a new kind of challenge (and what a bot can do in it), adding player types, writing the adapter that reads real players' events, or fixing a retention leak Daichi measured.
---

# Retention

Daichi measures where players are lost and which kind of player. You mark the game; `daichi sim` runs the
simulation for 0 tokens and `daichi leaks` lists the leaks.

<!-- loader -->
`daichi content add retention` copies the small part that takes the marks into the game's content loader (the
`daichi-content` skill). It records while the game is made and in a playtest build; the game players get records nothing.
<!-- end -->
<!-- no loader -->
The small part that takes the marks comes with Daichi's content loader, which this game's engine doesn't have yet. So
nothing is recorded here, and bots play without marks. The marks and split tests below are for games that have it.
<!-- end -->

## Marks

```ts
import { content } from "./content-loader";
import { retention } from "./content-loader/retention"; // keep the name: Daichi reads `retention.*("id")` calls
retention.step("first-kill");                // once per player; later calls are ignored
retention.level("forest-1").start();         // .fail() when the attempt is lost, .done() when passed
retention.hold(true);                        // an ad or a loading screen: not play time; hold(false) after
retention.splitTests(content);               // once at the start, before the game reads its numbers
```

- **Steps** are the moments a new player passes through, in player words (moves, first win, first shop visit,
  starts level 2).
- `level(id).start()` runs on every attempt, and exactly one of `.fail()` / `.done()` when it ends.
- Sessions, pure play time, runtime errors and quit strips (the last 30 s of a session that ended
  without moving on) are recorded without any call.

## Bots

A bot plays a level from a **Scenario with the level's id** (`.daichi/scenarios/gameplay/levels/forest-1.scenario.ts`, the
`daichi-test` skill): `run` starts the level, `bot` says what can be done in it and when it's over. A kind of
challenge many levels share is a helper in `.daichi/scenarios/shared/`. The game's own code has nothing of it.

<!-- engine -->
```ts
import { type Game, type Level, startLevel } from "../../shared/start"; // yours: the game's own functions and types

let level: Level;
export async function run(game: Game) { level = await startLevel(game, "forest-1"); }
export const bot = {
  actions: () => [{ id: "left" }, { id: "right" }, { id: "jump", best: level.nearPit() }],
  act: (id: string) => level.press(id),
  state: () => ({ done: level.won, failed: level.lost, x: level.hero.x }), // extra fields: bots spot dead ends
};
```
<!-- end -->

`best` is an optional hint (number or boolean) the bot follows when not erring. Fields that change as the player
gets somewhere (`x`, `score`) next to `done`/`failed` matter: when nothing changes for 15 s, bots record a dead end.

## Real players

A web build target with an address in its `collect` setting is a playtest build: it records its players and posts
`{ player, events }` and `{ player, strip }` there, to the game's own backend. Daichi reads them back through `.daichi/adapters/retention.ts`:

```ts
export async function events({ since }: { since: unknown }) {
  // From the game's backend: every event after `since`, each with its `player`.
  return { events: [{ player: "a1b2", t: 1730000000000, type: "step", id: "move", session: "s1", playMs: 4200 }], next: cursor };
}
```

Daichi hosts nothing. Split tests (`split-tests.json` in the game's source: some players get one preset of a tuning file, some
another) are started and applied by the user only.

## Pages

Retention's own pages cover most needs. When the user asks for a page of their own (cohorts, a level map),
write `.daichi/sections/retention/views/<id>.html`; it shows in Retention's More menu. It works like a Live ops page (the `daichi-liveops` skill, Pages);
its `daichi.call` runs `.daichi/adapters/retention.ts`.

## Files (`.daichi/retention/`)

What Daichi knows about the players; the game never reads them.

- `steps.json`: `{ "steps": [{ id, says, level? }] }` in order. `level` places the step in the
  simulation (the level it happens in).
- `levels.json`: `{ "levels": [{ id, name, difficulty?, minutes? }] }` in play order. `difficulty`
  (0–1) and `minutes` are guesses until plays measure them.
- `players/<id>.json`: `{ name, says, skill, learns, patience, sessionMinutes, boredom, returnDrive,
  mistakes, reactionMs }`, every number optional (schema defaults).
- `sets.json`: `{ "sets": [{ id, mix: { <type>: share } }] }`; shares add up to 1; the first set is
  the default.

Every id you mark in code must be listed (an unknown one is a check error).

## Measured leaks

Daichi shows where players are lost and who, not whether that's "bad": files hold measurements, not thresholds.
`daichi leaks` lists the measured leaks one line each (where, players lost, types); `daichi sim` prints the top
leak and what changed since the last run. Daichi compares before and after a fix and the user keeps or undoes it.

## Jobs

- **Fix this leak:** the brief names one leak with its evidence. Daichi compares before and after.
- **Real players:** `.daichi/adapters/retention.ts` (`events({ since })`) reads wherever the game sends playtest
  events; set the playtest target's `collect` if the game has a collector.
- **Player types:** 2–4 `players/<id>.json` files and a set mixing them. They are numbers, never personas or prompts.
