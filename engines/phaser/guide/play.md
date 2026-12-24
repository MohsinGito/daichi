## Scene files

A place laid out by hand (a level, a hall, a map, a background) is `<id>.scene.json`: `layers` (drawn in order),
`camera` (`size`, `bg`) and a node tree under `root`, each node on a `layer`. It places actors
(`"actor": "goblin"`), so the same unit in many places is one file, and rigged characters (`"character": "hero"`).
Code builds it with `content.scene(this, "hall")` and gets placed things by name (`hall.get("Party/Hero")`) to
add behaviour; anything code spawns later (bullets, pickups) is code's.

Names the code looks up are part of the file's contract: keep them when the layout changes.

An older `<id>.scene.ts` (plain Phaser that builds the place) still opens, but only with the game running, so
the user can't open it instantly or edit it by hand as easily.
