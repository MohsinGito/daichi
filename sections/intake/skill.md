---
name: daichi-intake
description: Load when studying other games the user brought (a finished study, an app, videos, links) or asked to find, into .daichi/reference/, or when copying a game the user brought in as our game.
---

# Intake

Intake has two jobs; your task says which is yours. A **study** learns other games and decides nothing
about ours (below). A **copy** makes a game the user already has into this game ([Copy a game as
ours](#copy-a-game-as-ours)).

## Study other games

A study leaves what was learned about the games the user pointed at (or asked to find) in
`.daichi/reference/<id>/`: what each game is, system by system, with numbers, tables, shots and feel.

A study decides nothing about our game and writes nothing in `docs/`, `.daichi/direction/` or `.daichi/content/`. What to
take from a reference (copy it, twist it, or do our own) is the next step, Design, where the user sees
the game drawn as a board and approves it. The study's notes are what Design draws from.

### How `.daichi/` is laid out

```
.daichi/
  reference/<id>/      one folder per reference: a game, a video set, a study's decoded material.
                       Daichi lists every folder here as a source; `source.json` (written by Daichi for
                       what the user brought) is optional for yours.
  design/              the next step's board (not yours)
  direction/  content/   our game: written after Design, not by you (so is `docs/` in the game's folder)
  local/               Daichi's own (sessions, index): leave it alone
```

### What the user brought

The task lists it: their words, and the files, folders and links they gave, where they are. Daichi
hasn't copied, sorted or read any of it. Bringing references in is part of the study:

- **References go in `.daichi/reference/<id>/`**, everything Design needs from them, so the project
  holds its own material. `cp -cR` on macOS clones big folders for free and in seconds.
- **A link to a game** (a store page, appmagic, a wiki, its site, a web game): `daichi ref fetch <link or
  source>` gets the app. It finds the game on Google Play and the App Store and tries the
  free ways first; a web game with no store app (Poki, itch.io) has its files saved instead. Each copy
  becomes its own app source to decode. If a line says `ask` (an account, a phone, the file), the user
  does that part; passwords stay with them.
- **An app, a web game, videos, links.** `daichi ref decode <source>` is free; a
  big app takes minutes.
- **A finished study of another game.** Its decoded material (guides, catalogs, exports, tables,
  shots, UI, animation, audio, story) goes in whole.
- **The user's own design docs** are our game, not a reference: leave them where they are; Design
  draws the board from them.

### Find games like it

When the task says to find games first (the user brought only an idea), the agent proposes 3–5 games like it,
each with a line on why and a store link, and the user says which count. Those are fetched
(`daichi ref fetch`) and studied. With no fit, the user goes to Design without references.

### What a study looks like

```
.daichi/reference/<id>/
  notes.md              what the game is, who it's for, how it earns, its loop, in a page
  systems/<system>.md   how each system works, with numbers in tables and where each comes from
  shots/                screenshots worth looking at (the game's card and Screens show them)
  media/clips/          short clips of moments that move (a hit, a reward, a menu)
  mockups/<screen>.html its key screens redrawn as mockups, when asked (the mockup guide)
  study/                what the game's page in Study shows (below)
```

The user reads the game on one page in Study, which fills in live while you work: what it is, the nine
areas, its characters, then **See all**, every screen, picture, clip, sound, doc and table it has (found
by Daichi, nothing to list). A store page and the app and trailer fetched from it are one game there; its
`study/` can be in any of their folders. Write `study/` as you go, so the user watches the game come
apart instead of waiting for the end. `daichi ref page <id>` shows what the page draws and what didn't
parse; `daichi ref items <id> [words]` finds anything in the game.

- **`study/game.json`**: the top of the page.

  ```json
  { "pitch": "Lane defense where a pinball machine pays the levelling candy.",
    "madeFor": "Casual collectors, 25–40, short sessions", "tags": ["Tower defense", "Android"],
    "stats": [ { "label": "Downloads", "value": "10M+", "cite": "https://play.google.com/…" } ],
    "verdicts": [ { "kind": "good", "text": "Battles never stop: they run in a corner window",
                    "how": "seen in play", "shot": "shots/15-auto-battle.jpg" },
                  { "kind": "bad", "text": "A paid offer at minute 19", "how": "players say" } ],
    "reel": ["shots/01-intro.jpg", "shots/05-battle.jpg"],
    "now": "Reading the shop" }
  ```
- **`study/<area>.json`**, one per area (`loop`, `economy`, `progression`, `look`, `ui`, `feel`,
  `audio`, `story`, `monetization`; another name is a section of its own, `title` names it). Every
  fact names where it came from; what you looked for and didn't find goes in `missing`. `blocks` draw
  it: pick the ones that show it best, with real shots and clips.

  ```json
  { "status": "learned", "summary": "Pinballs are the gate; the machine mostly pays candy.",
    "facts": [ { "text": "Candy is 94.6% of landings", "cite": "systems/economy.md" } ],
    "missing": [ "Capsule drop odds" ],
    "blocks": [ { "type": "flow", "title": "Where pinballs come from and go",
                  "sources": [ { "label": "Pinball trees", "note": "up to 50 per 8–10 h" } ],
                  "pool": { "label": "Pinballs" },
                  "sinks": [ { "label": "Candy", "share": 94.6, "cite": "systems/economy.md" } ] } ] }
  ```

  `status` is `reading` while you read it. Blocks (any area can use any):

  | `type` | draws | fields |
  |---|---|---|
  | `graph` | a loop, or screens joined by arrows | `layout` (`loop`, `map`), `nodes` `[{id, label, note, shot}]`, `edges` `[{from, to, label}]` |
  | `timeline` | the first session, events | `unit` (`s`, `min`, `day`), `items` `[{at, label, note, shot, tag}]` (`tag`: `teach`, `new`, `reward`, `offer`) |
  | `flow` | where something comes from and goes | `sources`, `pool`, `sinks`: `{label, note, share, cite}` |
  | `curve` | a measured curve | `x`, `y` (axis names), `points` `[{x, y, label, cite}]`, `until` (where measuring stopped) |
  | `steps` | a ladder (evolution, tiers) | `steps` `[{label, note, shot, color}]` |
  | `rows` | key numbers, unlocks, prices | `rows` `[{key, text, cite}]` |
  | `cycle` | who beats who | `items` `[{label, color}]` |
  | `annotated` | one screen explained | `shot`, `marks` `[{x, y, label, text}]` (x, y in % of the picture) |
  | `palette` | its colours by job | `colors` `[{hex, label}]` |
  | `timing` | a moment frame by frame | `length` (s), `rows` `[{label, from, to}]` (s), `clip` |
  | `cast` | who's who | `people` `[{name, role, quote, shot}]` |
  | `bars` | shares, sizes | `bars` `[{label, value, unit, note}]` |
  | `voices` | what players love and hate | `good`, `bad` (lines) |
  | `shots`, `clips` | a strip of pictures or clips | `items` `[{file, caption}]` |

  Every block takes a `title` and a `note`. Numbers are numbers.
- **`study/characters.json`**: the roster, every character, so the user can filter hundreds by what
  matters in this game (`facets`, in order). `rig` names a skeleton tools decoded
  (`anim/spine/export/<rig>`); it plays on the character. The user opens characters to play their
  moves, so decode every one the game has (`daichi ref spine`, `unity2d` or `baked` below, into
  `<source>/anim/spine/export/`) and name each on its character. It takes a `summary` and `blocks` too.

  ```json
  { "summary": "268 critters in 72 lines, five elements.", "facets": ["element", "rarity", "role"],
    "characters": [ { "name": "Zapup", "group": "Zapup", "step": 1,
                      "tags": { "element": "Lightning", "rarity": "Blue", "role": "Guardian" },
                      "text": "Volt Bolt: chain lightning", "how": "Starter",
                      "picture": "shots/34-zapup.jpg", "rig": "drch_Zapup",
                      "stats": [ { "label": "HP", "value": 820 } ], "cite": "systems/tataris.csv" } ] }
  ```

Paths (`shot`, `clip`, `picture`, `file`, `reel`, and a `cite` that is a file) are relative to the
game's folder (a part's works too); `clip` and `cite` take `@<seconds>` (`media/clips/raid.mp4@3.2`).

- **Bring to my game**: the user picks Skip, Idea or Copy per area (`picks.json`, theirs). Copy uses
  your `mapping.json` and `feel-map.json`, so tools move the exact numbers.

Numbers go in tables, as the source has them, with where they come from (`**Ref:** <file or table>`).
How the game earns (ads, purchases, prices, offers) and how it does (store ratings, installs, ranks, with
their source) are worth a section: Design weighs them.

### Tools

- `daichi ref status [source]`: what each source is and how big. `daichi ref decode <source>`.
- `daichi ref fetch <link|source>` gets the app (`--platform android|ios|web`, `--version`, `--via <way>`;
  `--ways` lists the ways and how they did lately). An iOS copy is FairPlay encrypted: its art, data,
  text and audio read fine, its code doesn't.
- `daichi ref phone open|pull|status <source>`: many games (most gacha games) download their art and
  data only after they open, so a decoded app holds just its title screen. `open` starts a store-style
  Android phone on this computer in a window, installs the app source and opens it; the user signs in
  there and lets the game download (check with `status`). `pull` copies what it downloaded into
  `.daichi/reference/<source>/device/`.
  A game that keeps its downloads in its private folder (`pull` finds little, the game says it
  downloaded a lot) gives them up only on a rooted phone: `adb exec-out "su 0 tar -cf - -C
  /data/data/<package> files" | tar -xf - -C <source>/device/private/<package>`. A game fetches a
  thing when it first shows it; what it never showed isn't there yet.
- `daichi ref play <game> [--minutes 60]`: plays the game open on a phone (`ref phone open` first) and
  films it, sound and all, into the game's clips (`media/clips/play-NN.mp4`, one per thing tried; a
  strip of each at a frame a second in `play/strips/`, to watch). Settings · Agent › Player says who plays.
  **Agent**: you do (through your own helper agents, if you can start them); it prints how: look with
  `daichi device shot <device>`, act with `daichi device tap <device> X Y` or `tap <device> "the red X"`
  (swipe, type), and before each new thing `--note "what you try"`. **Agent, with another player agent
  picked**: you coach, it plays; each run of the command is a round that agent plays (10 minutes;
  `--minutes N` for another length), and the command waits (8 minutes at most: run it again to keep
  watching) and reports when the round ends, with the player's last words. The player keeps
  `play/game-sense.md`, how to play this game, and each round starts from it: that is how it gets good at
  the game. Between rounds that notebook is your part: keep it true about the game (its screens, how
  things work, how to get stronger), facts rather than orders, so the player decides what to try. When it
  hits a wall (a fight it keeps losing, a stage it can't pass), find every way the game gives to get past
  one, in the game's files and the strips, and write them in. A game takes many rounds to learn. A wall
  isn't "nothing new": how a player gets past it is the game's progress, worth filming. Stop when the game
  won't let it go on (out of energy or plays), it's finished, or rounds stop finding anything new. **Direct**: a
  model plays (it reads `play/playbook.md` (write it first: what the game is, how it plays, what not to touch, like
  purchases) and `play/lessons.md`), and the command waits; it returns when the player is stuck: get it
  going, add a line to `lessons.md` (the mistake, and what to do instead), and run it again. Notes of
  what was tried: `play/notes.md`. `--stop` ends it. Never buy or spend real money.
- Tables: `daichi ref table <T>`, `daichi ref sql "select … from \"TbItem\""`, `daichi ref find <word>`,
  `daichi ref uses <value>`, `daichi ref digest <slug>`.
- `daichi ref spine <file|folder>`: when a game's Spine skeletons are 3.8 binaries (`.skel` whose first
  bytes name `3.8.x`; older Unity games), turns each into Spine 3.8 JSON beside it,
  which Daichi's rig, the demo packer and Spine viewers read.
- `daichi ref unity2d --out <dir> <bundle|folder>...`: when a Unity game animates its characters without
  Spine (sprites on bones, flipbooks, parts switched on and off), turns each animated character into
  Spine 4.0 JSON, atlas and images in its own folder (`--unity <version>` when the bundles' is stripped).
- `daichi ref baked --out <dir> <bundle|pack|folder>...`: when a Unity game has no skeletons for its
  characters but a position texture beside each (`*_position_all`, a material with
  `_VertexPositionTexture`, folders named "GPU Spine" or "VAT"), it baked every move into a texture to
  draw crowds. Turns each baked prefab into Spine 4.0 JSON, atlas and images in its own folder, its
  moves named as the game names them. Give it the app's bundles and what the game downloaded together;
  a pack holding many bundles back to back is read whole. Another studio's bake differs in details:
  the script says where to change it.
- `in/` and `raw/` can be huge. The study keeps one copy of the app (`in/`), what it unpacks to
  (`raw/extracted/`) and what the page shows or cites. Working copies, cut-up files and videos you download
  to look at go in `$DAICHI_SCRATCH`, which Daichi empties a few hours after the session stops.
- `daichi doctor` checks the tools intake uses; `--install` sets up the research Python, `--install <tool>`
  installs that one (`midscene`, for Direct play).

### Finishing

Code from a source stays unrun. A study ends with `daichi done` when it is in.

## Copy a game as ours

The user wants a game they already have (often their own, often an older Daichi project) to become this
game: same code, numbers and content, under our name. They reskin or change it afterwards, with Daichi.
A copy brings it in and sets Daichi up around it, so every part of Daichi shows it: it runs in
Scene and Play, its docs, Direction, roadmap and releases read, its content opens.

- **The game goes in the project root**, as it is: code, assets, tests, tools, its own notes. Copy whole
  (`cp -cR` clones for free), leaving out what is built or installed (`node_modules`, `dist`, `.git`) and
  secrets (`.env*`: tell the user which ones it needs). Use our name where the player or the tools see
  it (package name, title, ids, save keys); internal code names can stay.
- **What Daichi knew about it comes too.** A source with its own `.daichi/` may be from an older Daichi with
  another layout (`daichi.json`, `game/`, `ui/`, `art/`…). Read what is there and put each thing where
  this Daichi keeps it, in the format of that section's skill: `daichi-game` for docs, Direction and the
  roadmap, `daichi-release` for releases. The game's content stays the game's: a game on `@daichi/runtime`
  keeps its `.daichi/content/` and the runtime; anything else keeps its own files (the `daichi-content` skill
  has the formats Daichi opens on their own). The game was decided already: its docs are `status: decided`. Its references go to
  `.daichi/reference/` whole.
- **`.daichi/project.json`** says how Daichi runs and checks it: `engine`, `run` (`client`: the command and
  port that serve the game, so Scene and Play open it; a backend it needs gets its own entry), `gate`
  (its typecheck, tests, build), `design`, `assets` folders, `docs`.
- **It runs here.** Daichi adds its own link when it runs the game,
  so nothing goes into the game for that; fonts or sheets the game loads in its own boot go in `daichi.boot.ts` too.
- `daichi check` passes, or you tell the user what is left.

A copy ends with `daichi done` when the game runs in Daichi.
