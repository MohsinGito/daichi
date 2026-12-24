---
name: daichi-audio
description: Load when adding or changing sounds, music or the mix. Also holds this game's own sound direction, recipes and the user's latest decisions.
---

# Audio

A few sounds are fine the plain way, played by the engine itself (below). For several clips for one event, ducking, or
music that fades over, the sounds go in two files the user can tune, and the game plays them by event.
<!-- parts -->
`daichi content add sound` copies the small player that does it into the game (`src/content-loader/`).
<!-- end -->
<!-- no parts -->
Daichi has no player to copy in for this game's engine: write the files the same way and read them in one small module of
the game's own.
<!-- end -->
Generating (below) works the same either way.

## Files

In a folder named `audio` anywhere in the game's source:

- `audio/events.json`: event id → `{ clips, bus, volume, pitch, cooldown, loop, fade }`. A clip is a path in the
  folder the game is served from (`public/sounds/tap.mp3` is `"sounds/tap.mp3"`).
- `audio/buses.json`: bus → `{ volume, duck: { by, amount } }`.

```json
"ui.tap": { "clips": ["sounds/tap1.mp3", "sounds/tap2.mp3"], "bus": "ui", "volume": 0.6, "pitch": [0.95, 1.05], "cooldown": 40 }
```

`cooldown` (ms) stops rapid repeats.

## Code

<!-- no parts -->
With these names, so Daichi sees in JavaScript and TypeScript code which event is played where:
<!-- end -->

```ts
import { sound } from "./content-loader/sound";
sound.play("ui.tap");               // a clip of the event, picked at random
const stop = sound.play("engine");  // one with `loop` goes on until stop()
sound.playMusic("music.frost");     // loops, and fades over from the track that plays
sound.volume("music", 0.5);         // a settings slider; "master" is everything
```

<!-- loader -->
Effects name these events in their `sound` layers (`"type": "sound", "sound": "crit"`), so an effect plays its look and its
sound together. Tell the loader once who plays them: `(id) => sound.play(id)`.
<!-- end -->

<!-- engine -->
Loading and playing a sound the plain way is as this engine does it: the `daichi-engine` skill, when the game has it.
<!-- end -->

## Buses

`music`, `sfx`, `ui`, `voice`, with default volumes. Duck music under voice or big sfx (`"duck": { "by": ["voice"],
"amount": 0.5 }`: half as loud meanwhile).

## Generating

Make clips with `daichi gen`: it uses the service picked in Settings, holds the key and adds the cost to your
session. When Sound is set to Agent there, it says so instead: make the clips with your own tools and save them
where it says.

- `daichi gen sfx "<prompt>" --seconds 1.5 --count 3 --out <audio dir>/ui/coin` → `coin-1.mp3`…`coin-3.mp3`
- `daichi gen music "<prompt>" --seconds 60 --opt instrumental=true --out <audio dir>/music/frost`
- `daichi gen voice "<words>" --opt voice=<voice id> --out <audio dir>/voice/intro`

Each call prints the files and what they cost. Prompts follow the Audio card's language (mood, instruments, length). Unset `--seconds`, the service picks the length (ElevenLabs charges more for that). Daichi checks the loudness range.

## Learning

Record general taste from the user with `daichi direction learn audio "<line>"`. This game's sound direction and recipes are at the end of this skill.

## For a task

A release task makes its own sounds: its checklist names them as plain items. `daichi task show <task>` prints
the whole task with its context. Tick a finished item with what was made (`sound:<id>`):
`daichi task tick <task> <n> --evidence "…"`. The tick moves the task on and shows the thing as made for it.
