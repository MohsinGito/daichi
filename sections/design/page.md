# The game's page (the `page` job, and after every task that builds something)

Design's home is one page: the whole game in the order a player lives it, how much of it is real, and
what the user should play and look for. The user has no time to read docs; this page is how they know
their game. You write it as small files in `.mosim/design/page/`; Mosim draws what parses.
`mosim design page` shows it as Mosim draws it: each stop's things and states, the checks with the
user's marks and their words, the Scenarios no stop names, and what didn't parse.

Read the docs (`docs/`), the releases (`mosim release list`, their tasks and logs) and the Scenarios
(`mosim scenario list`) first. Write only what you checked: a thing is `built` when it is in the game
and plays, not when a doc describes it.

## `game.json`

```json
{ "name": "Claw x Crown",
  "line": "You inherit a hotel between Heaven and Hell. Your guests fight on their own.",
  "art": ".mosim/art/key/pitch.png",
  "stats": [ { "value": "20 hours", "label": "playable today" },
             { "value": "Level 40", "label": "of 250" } ],
  "stops": [ "hook", "first-session", "ashport", "gardens", "mid", "late", "around" ],
  "ten": [ "gardens/vault-run", "hook/first-fight-fast" ] }
```

- `stops`: the stops in the order a player lives them (first minutes, first session, each world or
  stretch of levels, then what sits around the main path). Each is a file `<stop>.json` beside it.
- `stats`: up to three numbers that say how big the playable game is today. Mosim adds the things
  built and the checks waiting.
- `ten`: the few checks most worth ten minutes now, as `<stop>/<check id>`: what is new, and the
  known weak spots.

## `<stop>.json`

```json
{ "title": "The hook", "when": "0 to 3 minutes",
  "line": "A title, a fight you're meant to lose, and your name in the register.",
  "art": ".mosim/art/cine/last-night.png", "play": "last-night",
  "lead": "The player is thrown straight into a boss fight they can't win. The party falls…",
  "numbers": [ { "value": "0:05", "label": "to the first fight", "note": "Theirs takes 0:20",
                 "cite": "docs/gdd/ux-ftue.md" } ],
  "blocks": [ { "type": "bars", "title": "Seconds until the first fight",
                "bars": [ { "label": "Yours", "value": 5 }, { "label": "Theirs", "value": 20 } ] } ],
  "beats": [ { "label": "The Last Night", "note": "The fight begins at 0:05", "play": "last-night" } ],
  "things": [ { "label": "The planned loss", "state": "built", "play": "last-night.final-slam",
                "doc": "features/combat", "release": "v0-1" } ],
  "checks": [ { "id": "first-fight-fast", "ask": "Does the first fight start fast?",
                "look": "You should be fighting within five seconds of the title. No menus first.",
                "minutes": 1, "play": "last-night.first-slam", "doc": "gdd/ux-ftue" } ] }
```

- `lead`: a short paragraph a player could have written: what happens here and why it matters.
- `play` is a Scenario id (`mosim scenario list`). Mosim shows that Scenario's current picture where
  no `shot` (a beat, a check) or `art` (the stop) is given, and opens it on Play. With no Scenario of
  that id there is no button, so a built thing worth playing wants a Scenario.
- `doc` is a doc id (`features/pets` for `docs/features/pets.md`). `release` is a release id (`v0-4`);
  things of the newest release the page names show as **new**.
- `state` is your word for each thing: `built` (in the game, plays), `building` (a task is on it) or
  `designed` (in the docs only). Mosim never works it out. The stop's bar is its built things of all
  its things, and "Your game stops here today" sits before the first stop with nothing built.
- `beats`: what happens, in order, as a strip of screens (`label`, `note`, and `play` or `shot`).
- `numbers`: the stop's big numbers, each with where it comes from (`cite`: a doc, a table, a link).
- `blocks` are the drawings of the `mosim-intake` skill (`graph`, `timeline`, `flow`, `curve`,
  `steps`, `rows`, `cycle`, `annotated`, `palette`, `timing`, `cast`, `bars`, `voices`, `shots`,
  `clips`), same fields. One or two per stop, where a picture says it faster than words: the loop, the
  pace against the reference, where this stretch sits on the ladder.
- Pictures (`art`, `shot`, a block's files) are paths from the game's folder.

## A good check

One thing to play, and what the player should see or feel, in plain words, with its minutes.

- `ask` is a question the user can answer by playing: "Does losing feel like story?", not "Review the
  loss flow".
- `look` says what right looks like, with the number when there is one: "You should be fighting within
  five seconds of the title."
- It names the Scenario that lands the user on that moment (`play`). A check they can't play is a
  question for the chat, not a check.
- Its `id` stays the same while it asks the same thing: the user's mark is kept by it. Something new
  to look at gets a new id, and so waits for them again.
- What the user finds off comes to an agent with their words. When it is fixed, write the check under
  a new id so they look again.

## Keeping it true

When a task builds something, add it to its stop (or flip its `state`) with a check for the user, in
the same change. When the docs add a part of the game, add it as `designed`. Then run
`mosim design page` and read it as the user will.
