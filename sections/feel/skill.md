---
name: daichi-feel
description: Load when adding or tuning the feedback (shake, flash, squash, particles, numbers) a moment plays. Also holds this game's own feel direction, recipes and the user's latest decisions.
---

# Feel

<!-- no loader -->
Daichi has no content loader for this game's engine, so an effect is code, made the engine's own way (the `daichi-engine`
skill). Each is one whole piece the code plays anywhere, with its numbers (strength, time, colour, how many) in a tuning
file (`daichi-config`) that names the Scenario it shows in, and a VFX Scenario that plays it alone (`daichi-test`): then the
user sees it again and again while they drag its numbers. Its sound is a line of code beside it.
<!-- end -->
<!-- loader -->
An effect with a look is a content file in the game's own source, `<id>.feel.json`, played with
`content.feel(...)`. Load `daichi-content` first: it says where the files go and how code plays them. Plain code
works too (a camera shake, a tween, an emitter), with its numbers in a tuning file. A moment's
sound is a layer of its effect (`"type": "sound", "sound": "crit"`: a sound the game loaded, or an event of the
`daichi-audio` skill), or a line of code beside it.

`feel/profile.json` in the game's source holds the knobs for all effects at once: `juice` (every strength), `shake`,
`hitstop` (each multiplies what the files say) and `number` (the style of numbers). Play › Scenarios has them as sliders.

## Layers

```json
{ "layers": [
    { "t": 0, "type": "hitstop", "duration": 60, "label": "freeze" },
    { "t": 0, "type": "flash", "color": "flame", "duration": 80 },
    { "t": 60, "type": "number", "style": "number", "value": "@amount", "rise": 80 }
  ] }
```

`t` is the start in ms, `duration` how long (200 when left out), `target` what it plays on (below), `ease` one of
`linear`, `quadIn`, `quadOut`, `quadInOut`, `cubicOut`, `sineInOut`, `backIn`, `backOut`, `elasticOut`, `bounceOut`,
`expoOut`. A short `label` per layer is what the timeline shows.

| `type` | What it does | Its own values (when left out) |
|---|---|---|
| `shake` | the camera | `amount` in px (6) |
| `flash` | the whole picture | `color` (white), `alpha` (0.5) |
| `camera` | zooms in and back | `zoom` (1.1) |
| `hitstop`, `slowmo` | time stands still, or goes slow | `scale` for `slowmo` (0.3) |
| `squash` | wide and flat, and back | `amount` (0.12) |
| `punch` | a push, and back | `offset` in px (`[0, -16]`) |
| `tween` | goes there and stays | `to`: `x`, `y`, `angle` from where it is; `scale`, `alpha` as they end |
| `particles` | a burst | `count` (12), `preset` (`embers`; `sparks`, `snow`, `confetti`), `image`, `size`, `color` for drawn art |
| `sprite` | drawn art | below |
| `number` | a number that rises, with a `+` in front | `value`, `style`, `scale`, `rise` in px (80) |
| `ring` | a ring that grows | `radius` in px (`[10, 120]`), `width` (6), `color` |
| `trail` | a line behind what moves | `color` |
| `sound` | a sound | `sound`. Its loudness is set where the sound is |

`squash`, `punch` and `tween` move the thing itself. Where the game's code moves or scales it too, play them on a part
inside it.

## Effect art

Layers can be drawn in code (dots, rings, flashes) or play effect art (bursts, slashes, glows, smoke, sparkles).
Effect art is requested the way the `daichi-art` skill says and kept with the game's other art, in `effects/`. A flipbook is one request for all
its frames, numbered and on the same canvas so they line up. Two layers play it:

- `sprite` shows `image` (pops in, fades out) or a flipbook `frames: [...]` spread over `duration`, or at `fps`.
  Also `scale`, `offset`, `angle`, `fade` (ms), `color` (tint) and `blend: "add"` for glows.
- `particles` with `image` (one path or a list) bursts the art instead of dots; `preset` still gives the motion,
  `size` scales it.

An effect the game's code draws (a slash, a burst) is one whole piece the code plays anywhere, with its own VFX
Scenario (`daichi-test`) that plays it alone so the user can see and tune it.

## Target

`target` is `at` (whatever code passed), a named part of it (`Reward`), `camera` or `screen`. Layers may override it.
<!-- end -->

## Tuning

This game's own feel is at the end of this skill (and its effects are the `direction-vfx` skill): the direction, its
recipes and the user's latest decisions. A moment with a recipe follows it: `daichi recipe show feel/<id>` has it
step by step, its board (`daichi board status recipe:feel/<id>`) what the user brought, and
`daichi show clip:<file>` the reference's frames to compare with your moment, played your own way.
<!-- loader -->
The feel file names its
recipe (`"recipe": "feel/run-attack"`) and each layer the step it plays (`"step": "cast-ring"`); steps done in
plain code go in `"steps"`.
<!-- end -->
A general change from the user is recorded in the recipe (`recipes.md` in the
`daichi-game` skill) or with `daichi direction learn feel "<line>"`.

## For a task

A release task can ask this tab for something: checklist items tagged `[feel]`, listed in the tab as not made yet.
`daichi task requests feel` lists them as `<task> <n>`; `daichi task show <task> <n>` prints one, and `daichi task show <task>` the whole task with its context. A texture the moment needs that the game doesn't have yet is part of the request (see the `daichi-art` skill). Tick a finished item with what was made (`moment:<id>`, `art:<id>`):
`daichi task tick <task> <n> --evidence "…"`. The tick moves the task on and shows the thing as made for it.
