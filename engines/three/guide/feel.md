## In Three.js

- Distances are in pixels, as everywhere in these files: `unit` in `content.attach` says how many make one unit of the
  world (100 when left out). `punch` can take three numbers instead (`"offset": [0, 0.3, 0]`), which are world units.
- What it plays on (`at`) is an `Object3D`, a point (`{ x, y, z }`) or one part of a screen (`shop.get("Panel")`). A
  named part as `target` is looked for in an `Object3D` only.
- The parts of a screen lie side by side in the page, whatever their tree is: a squash of the panel moves the panel,
  not the text and buttons on it. A placed actor's own element is empty: play on a part of it, by its whole path
  (`shop.get("Shop/Panel/Buy/Button")`).
- `flash`, `number`, `ring` and `sprite` are drawn flat over everything, open screens too, in pixels of the page: they
  are as big far away as near. `particles` and `trail` are in the world. A burst without an `image` is small dots,
  hard to see from far: give it one.
- `particles` with a list of images uses the first one. `trail` follows an object, not a point.
- A `sound` is played by the function given to `content.attach`: an event of the `sound` part (`daichi-audio`).
- `hitstop` and `slowmo` slow the game itself only when its frame goes through `content.update(dt)` (`daichi-content`).
