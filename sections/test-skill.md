---
name: daichi-test
description: Load to play the running game (real input, pictures, its state) or to write Scenarios.
---

# Test

Ways to see the running game: real input, pictures, its state, and Scenarios that jump straight to a situation.
You play and check the game your own way; Daichi doesn't play it for you.

## The running game

Daichi serves the game from its dev server: `.daichi/project.json` `run.client` has the command and port (or
`url`).

- Real input: keys, clicks, taps, drags, on the project's `devices` sizes, with whatever browser tool your CLI
  has (a short Playwright script in `$DAICHI_SCRATCH` works anywhere). Pictures go in `$DAICHI_SCRATCH` too.
- `globalThis.__daichiState`, when the game sets it (an object, or a function returning one), is its state. The
  game can expose any value you want to read.
- `globalThis.__daichiIssues()` lists problems Daichi noticed; read the console too.
- `?daichi=game&scenario=<id>` starts at a Scenario, so a deep state is reached fast and the same way each time.
  Daichi's link (and with it Scenarios) is in the game when Daichi started its dev server (`daichi run list`,
  `daichi run restart <name>`).
- `daichi show device:<id>` pictures a real phone; `daichi device list` shows phones, emulators and browsers,
  `daichi device log <device>` a device's log.

## Scenarios

A Scenario is a test-only shortcut into one situation ("level 2, 0 coins", "boss fight, full health"): a file in
Daichi's folder, `.daichi/scenarios/<group>/<id>.scenario.ts`, never in the game's code. The top folder says where
the user finds it: `screens/` (a screen or popup: Screens), `vfx/` (one effect on its own: VFX), `gameplay/`
(anything else happening in play: Gameplay). Below that, group freely (`gameplay/fights/`); the id is the file
name, so it must be unique. The game never imports them, so builds
never contain them; Daichi's link loads them. Several Scenarios starting a level the same way share one helper you
write once in `.daichi/scenarios/shared/`; it imports the game's code by relative path.

**A Scenario is the game, started at that moment.** When `run` ends, the player has the controls and the game
plays on exactly as if they had played there themselves: input works, enemies move, timers tick, winning or
losing leads where it normally does.

- Get there through the game's own code: its level start, its save/load, its real state (health, coins, wave).
  Never draw a look-alike, pause, or stub out systems to fake the picture.
- If the game can't start at that moment yet, give it a way to (a "start here with this state" function). A
  game that can start anywhere is better built anyway, and every Scenario after reuses it.
- Daichi keeps no progress for you: the game's own state is the progress.

```ts
// .daichi/scenarios/gameplay/fights/boss.scenario.ts
import type Phaser from "phaser";
import type { Kit } from "../../shared/kit"; // yours: a small type of the toolkit calls you use (below)
import { startLevel } from "../../shared/start";

export const name = "Boss fight, full health";
export async function run(game: Phaser.Game, daichi: Kit) {
  await startLevel(game, "Boss", { hp: 100 });
  await daichi.settled(); // resolve once the situation is on screen and has finished coming in
}
```

`run`'s second argument is Daichi's toolkit for waiting on the game itself rather than on a fixed time. A wait
that never ends fails with what it waited for.

- `daichi.until(() => value, "what")`: checks every frame, gives back the first truthy value.
- `daichi.settled()`: nothing with an end is moving (tweens, camera fades); idle loops don't count. Daichi
  can't see a Three.js game animate, so there it waits a few frames: wait on the game's state instead.
- `daichi.happened("scene:Battle")`: a sound, scene or effect, by the names a take records.
- `daichi.tap(x, y)` (canvas pixels) or `daichi.tap(object)`, and `daichi.press("Space")`: input as a player's.
- `daichi.frames(n)`: a few frames, when that's all a step needs.
- `daichi.step("start", "label")`: names the situation it sets up ("Level 1 · Meadow"); Play shows it under
  the Scenario's name. Short plain words a player would use.
- `daichi.watch("Speed", () => hero.speed, { unit: "px/s" })`: a number of the running game, shown in Play's
  Inspector under Game state from when this Scenario runs, always current.

While a Scenario runs (until a little after `run` settles), the game notes on its own which moments it plays,
so Play shows its effects. Configs name the Scenario they show in themselves (`"see": "<id>"` in their tuning
file, the `daichi-config` skill), so a Scenario that really plays the thing (jumps, gets hit, buys) inside `run`
is the one to name; one that only teleports into the end state shows nothing changing.

A Scenario with a level's id can also say what a bot does there (`export const bot`), so Daichi's player types can
play that level (the `daichi-retention` skill, Bots).

### VFX: effects on their own

Each visual effect (a slash, a hit spark, an explosion, a heal glow) is one whole piece in the game's code that
plays wherever it's needed (`playGaleSlash(scene, x, y, opts)`), the way a prefab is dropped into an attack.
Effects get Scenarios in `vfx/` that show **only the effect**, in empty space, again and again: a 2D effect in
plain 2D space, a 3D one in an empty 3D scene the user can turn. Nothing else is drawn: no characters, enemies,
bars, numbers, floor, HUD or camera shake. It's the one Scenario that isn't the game at a moment.

- One Scenario per family of effects (`arts`, `hits`, `deaths`), one chapter per effect; its own `run` plays them
  all one after another.
- An effect that aims from a caster at targets, or follows a body, gets them invisible: hidden stand-ins on
  the spots they'd hold, so the effect lands where it would and nothing but it shows.
- Always centred, the same way for every effect: its main part (where it lands; the caster for one on itself)
  sits in the exact middle of the view on any screen size, never where the game happens to place it. Nothing
  (a level's edges, a camera's limits) may push it off. Check it in a picture on a tall and a wide screen.
- A plain background, dark by default; an `inputs` choice switches it (light, checker) and the speed.
- Its numbers (size, speed, colour, count) are Configs that name its Scenario (`"see"`), so the sliders sit
  beside it and a change is the game's own.
- The empty stage is written once in `.daichi/scenarios/shared/` and reused; the game never imports it.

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

### Start with and Events: what the user changes

Play shows a picked Scenario's controls on the right, so the user can try things without asking you:

- **Start with**: `export const inputs`, the values it starts from ("Health", "Wave", "Hard mode"). `run` gets
  them as its third argument, each the user's value or its `default`; a change plays it again with them.
- **Events**: `export const events`, buttons the user fires while it runs ("Drop a loot box", "Spawn 3
  enemies"). Each `run(game, inputs, daichi)` makes it happen through the game's own code and may return a short
  line to show. You fire one with `daichi action run <scenario>:<event>`.

Both use the same input types as Actions (below). Add the few that matter to this situation; write them as
plain values in the file so Daichi lists them before the game runs.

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

### Quick jump: switching without a restart

By default, picking a Scenario restarts the game on a fresh page, so nothing from before gets in its way.
That is reliable but takes as long as the game takes to load. A Scenario whose `run` puts the game in its
situation from wherever it is now (it stops a running fight, closes screens, resets the player and the scene,
the way a fresh start would) can say so, and Play then jumps to it in the running game, close to instantly:

```ts
export const quickJump = true;
```

Its chapters share it. If a quick jump throws or hangs, the game restarts on it anyway.

### Chapters: one jump point per moment

Daichi can't fast-forward a game, so a long Scenario (a whole fight) only shows its last moment after playing all
the ones before. Give a Scenario chapters, like the cases of a test file: each sets up right before one moment the
player feels and plays it, sharing the file's setup code. Each chapter is a Scenario of its own,
`<id>.<chapter>`: in its Scenario's Jump to list, jumped to at once, and named by the knobs its moment shows (`"see": "<id>.<chapter>"`),
so changing a knob replays old and new side by side from that moment.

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

The game's code needs those beats as pieces that can start on their own (set the stage, then play one beat),
which is good structure anyway. Add a chapter for each moment its knobs shape. Write each chapter's `name` as
plain text in the file (not built by a helper), so Daichi can list it before the game runs.

Scene view runs one Scenario right after another in the same open game, so a Scenario that sets its situation
up from scratch (positions, health, timers, score) works the same every time. Daichi seeds `Math.random` and Phaser's random for each run and uses a fresh browser profile (a new player).

- `daichi scenario list`: every Scenario, ok or broken by reading the code (a missing `run`, a scene, sound or
  image key no code has any more, code that doesn't parse), with `file:line`.
- To see one play, open the game at `?daichi=game&scenario=<id>` your own way.

## Actions

An Action is a button the user clicks in Play › Actions while the game runs, to change it on the spot: give
coins, clear the save, unlock every level, skip to the next wave, spawn a boss. Make the ones that help with this
game as it grows, and when the user asks for one. Each is a file in `.daichi/actions/<group>/<id>.action.ts`
(never in the game's code; builds never contain them). The folder is the group the user sees (`player/`,
`save/`, `levels/`); the id is the file name, so it must be unique.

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

- `inputs` are what the user fills in first: `number`, `text`, `toggle` or `choice` (with `options`), each with
  an optional `label` and `default`.
- Write `name`, `description`, `needsGame` and `inputs` as plain values in the file (not built by a helper):
  Daichi reads them from the file, so the button shows even when the game isn't running.
- By default an action needs the running game: `run(game, inputs, daichi)` gets the game as a Scenario's `run`
  does, and the same toolkit, and the button can't be clicked until the game runs. Decide per action: one
  that doesn't need the game (edit a save file on disk, reset a data file, write a test file) says
  `export const needsGame = false;` and its `run(inputs, { root })` runs in Node in the game's folder, any time.
- What `run` returns (or a promise of it) shows under the button; an error it throws shows as why it failed.
- Give each action a picture: `<id>.svg` beside its file (`.daichi/actions/player/give-coins.svg`), a small
  square drawing of what it does (a coin stack, a trash can, an unlocked padlock) that reads at 40 px on a dark
  card. It shows on the action's button.
- `daichi action list` shows them as the user sees them; `daichi action run <id> --input amount=500` presses
  one (in the game Play shows, unless it doesn't need it) and prints what it said back or why it failed, so you
  see what the user will.
- Shared helpers go in `.daichi/actions/shared/` and import the game's code by relative path.
