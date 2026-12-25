## In Phaser

The numbers of an effect in plain code can also stand there as literals: the user can tune those by hand.

- Distances are in the game's own pixels, and an effect stands in the world, at the middle of the object it is played on.
- An open screen is above it: only `flash` covers a screen. To make a popup jump, play `squash`, `punch` or `tween` on a part
  of it (`shop.get("Panel")`); rings, particles and pictures stay behind it. To celebrate with those, close the screen first,
  and play them on something in the world.
- `hitstop` and `slowmo` slow the scene's tweens, timers and arcade physics, not what you move yourself in `update` (the
  `daichi-engine` skill says how to make it follow).
- Effect art loads when it is first shown, so the first time comes a moment late. Load it in `preload` with its path as the
  key and it is there: `this.load.image("assets/effects/spark.png", "assets/effects/spark.png")`.
