---
name: daichi-config
description: Load when a number shapes how the game plays (speed, jump, health, damage, spawn rate, wave size, camera lag, timers), or when asked to make something feel different.
---

# Configs

## The rule

Numbers a player would feel change can be tried at other values. Put the few worth trying (a jump height,
an enemy's speed, a wave size) in a **tuning file** with words for each, as you build the system that uses
them. Few means the ones a designer would really reach for: one "Run speed" that scales four speeds beats four
rows, and data (ids, option lists, names, art paths) stays in code or content. The user can ask for more.

## What the user sees

Play › Configs is a property grid: one section per tuning file (its `name`; `presets` as quick picks on
top), each knob a row with its control, `key` ones first and `advanced` ones under More. The user drags a
number sideways to change it; the game updates at once. Picking a row opens it on the right: `says`, the
value with its `low`/`high` words at the ends, its value in each preset, and where it shows (the Scenario its `see` names).
Changes stay unsaved until the user hits Save (Reset, or leaving the tab, puts them back); they can be replayed old and new side by side first. A knob with no `see`, or one naming a
Scenario that doesn't exist, has a warning on its row, and its inspector offers **Make a scenario for it**. So the file is the UI: good names, sections and
words are what make it usable.

## Tuning files: `<id>.tuning.json`

Anywhere in the game's source; the file name is the id. One file per system, named in player words
(`player`, `camera`, `waves`). The code gets the file's `values`, and Daichi changes both the file and the running game's
object in place: a value read at the time of use is always current, one copied into a field at boot (a pool size, a
tilemap) misses changes unless it is read again or the knob is marked `apply`.

<!-- engine -->
A literal in code can often still be nudged by hand; it just has no words, range or presets.

<!-- loader -->
The game reads it through its content loader (`daichi content add` copies it in the first time; the `daichi-content`
skill):

```ts
import { content } from "./content-loader";
const player = content.config("player");           // player.tuning.json's values: the same object all run
hero.x += dir * player.run.speed * dt;             // read at the time of use, so it's always current
content.onConfigChange(() => rebuildPool());       // re-read what you copied at boot
```

Strict TypeScript wants to know its shape: `content.config<{ run: { speed: number } }>("player")`.
<!-- end -->
<!-- no loader -->
A game that is built with Vite imports the file:

```ts
import { values as player } from "./player.tuning.json"; // the same object all run
hero.x += dir * player.run.speed * dt;                   // read at the time of use, so it's always current
```

A game that can't import a file (another language, no Vite) reads it at its start and gets every change from its
engine's side of Daichi: the `daichi-engine` skill says how.
<!-- end -->
<!-- end -->

```json
{ "id": "player", "name": "Player", "says": "How the hero moves, jumps and takes hits.",
  "values": { "jump": { "height": 420, "coyoteMs": 90 }, "maxHp": 5 },
  "knobs": {
    "jump.height": { "says": "How high the hero jumps.", "min": 200, "max": 800, "unit": "px",
                     "low": "heavy", "high": "floaty", "key": true, "see": "jump-pit" },
    "jump.coyoteMs": { "advanced": true }
  },
  "presets": { "Easy": { "maxHp": 8 } } }
```

- **Words are the UI.** For each knob a person would touch write `says` (one sentence for the player)
  and `low`/`high` (what each end feels like). Mark the few that define the game `key: true` (Daichi shows
  them first). Internals: `advanced: true`. Optional: `name`, `step`, `options`, `apply` (`scene`,
  `restart`), `tags`. `waves[*].count` gives every row of a list the same knob. `min`/`max` are checked.
- **The control comes from the value.** A number is a slider (give it `min`/`max`/`unit`; without them the
  range is guessed as 0 to twice the value), `true`/`false` a toggle, `"#rrggbb"` a colour, 2–4 numbers a
  vector, a longer list of numbers a curve, a list of objects a table, anything else text. Set `view` only to
  override: `"choice"` with `options` for a fixed set (`"options": ["tight", "smooth", "lazy"]`).
- **Presets** are named sets of values for one file (`"Easy"`, `"Arcade"`): a whole feel the user can switch
  to in one click. Add them when the system has clear styles worth comparing.
- **Make it visible.** Every moment a knob shapes has a Scenario or a chapter of one that sets up right before
  it and plays it (the `daichi-test` skill), and the knob names it: `"see": "<scenario id>"` (a chapter is
  `<id>.<chapter>`). Put `see` once at the top of the file when the whole system shows in one Scenario
  (`"see": "wave-5"`), and on a knob that shows elsewhere. One Scenario can show many knobs. The user picks a
  knob and jumps straight there, and old and new play side by side from it. `daichi config list` shows every
  knob with the Scenario it names, `no Scenario`, or `no such Scenario`.

## Old and new, side by side

When someone changes a knob and presses Play, Daichi opens two fresh copies of the game, one with the
old values and one with the new, and replays what they just did in both: it jumps to the last scenario,
seeds `Math.random` (and the engine's own random numbers) the same, and plays back their keys and pointer on the
same timing. So the only difference on screen should be the change. That holds when:

- a scenario starts the situation over from scratch (positions, health, enemies, timers, score), not
  from whatever state the game was in;
- the game takes input from normal page keyboard and pointer events, and its randomness comes from
  `Math.random` or the engine's, not its own unseeded generator;
- gameplay moves with the game's clock, so both copies run alike.

## Tuning

`daichi config find "floaty"` finds a knob (`daichi config list --key` lists the key ones).
`daichi config set player.jump.height 480` changes a value (editing the file works too); values stay inside min/max.
A tuning request changes values, not code. When no knob covers it, add the knob (value, words, scenario).
