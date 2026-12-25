---
name: daichi-play
description: Load when making or changing a place (a level, a hall, a map), or a character or object that is placed or reused: scene and actor files, their nodes, transforms and layers.
---

# Play

<!-- no loader -->
Daichi has no content loader for this game's engine, so places and characters are made the engine's own way (the
`daichi-engine` skill) and the user sees them in the running game, and in Play › Scenes when the engine keeps scenes in
files of its own. Three things keep them easy to change:

- A Scenario for each place and each kind of character, so the user can stand in front of it in one click
  (`daichi-test`).
- The numbers that shape them (how far apart, how many, how big, how fast) in a tuning file (`daichi-config`).
- A character or object that is reused is made in one place in the code, so a change to it is a change everywhere.
<!-- end -->
<!-- loader -->
A character or object that is placed or reused is a content file in the game's own source, `<id>.actor.json`.
Load `daichi-content` first: it says where the files go and how code builds them. A place is a scene file
where this engine has them (below). Behaviour stays in code; placement and look live in the files.

Daichi draws scenes and actors from their files on its own stage, without the game running; the game's code
doesn't run there. What a scene or actor looks like when the game opens it should be what its file says.
<!-- end -->

<!-- engine -->
<!-- loader -->
## Scene files

A place laid out by hand (a level, a hall, a map, a background) is `<id>.scene.json`: `layers` (drawn in order),
`camera` (`size`, `bg`) and a node tree under `root`, each node on a `layer`. It places actors
(`"actor": "goblin"`), so the same unit in many places is one file, and rigged characters (`"character": "hero"`).
Code builds it through the content loader and gets placed things by name (`hall.get("Party/Hero")`) to add behaviour; anything code spawns later (bullets, pickups) is code's.

Names the code looks up are part of the file's contract: keep them when the layout changes.

Whether this engine's loader has scene files shows in its `index.ts`: the kinds of file it reads are listed there. Where it
has none, a place is laid out in code, from actors.
<!-- end -->
<!-- end -->
<!-- loader -->

## Nodes

An actor is a node tree under `root`, the same node format as a screen. World types: `group`, `sprite` (image,
frame, tint, flip), `shape`, `text`, `particles`, `slot`; 3D adds `mesh` (model or primitive) and `light` (ambient,
directional, point). Nest actors with `"actor": "chest"` and override with `props`. Declare an actor's props at
the top with defaults: `"props": { "tier": { "type": "number", "default": 1 } }`, read as `@tier` inside it.
`bind` names a part code can grab.

## Transforms

World nodes use `transform`, not `rect`. 2D: `{ "pos": [x, y], "rot": deg, "scale": [sx, sy] }`. 3D:
`{ "pos": [x, y, z], "rot": [x, y, z], "scale": 1 }` in degrees.

## Finding

`daichi content list` lists the game's content files.

## Reuse

An actor used in many places is one file the user edits once.
<!-- end -->
