A number that stands in code can't be changed by hand in a Three.js game, so one the user should reach is in such a file.

The game reads it through its content loader (`daichi content add` copies it
in the first time; the `daichi-content` skill):

```ts
import { content } from "./content-loader";
const player = content.config("player");              // player.tuning.json's values: the same object all run
hero.position.x += dir * player.run.speed * dt;       // read at the time of use, so it's always current
content.onConfigChange(() => rebuildForest());        // re-read what you copied at boot
```

What was made from a number at the start (a geometry's size, how many instances, a light's strength) is such a copy: make
it again, or set it again, in `onConfigChange`. Strict TypeScript wants to know the shape:
`content.config<{ run: { speed: number } }>("player")`.

Daichi seeds `Math.random` and Three's `MathUtils.seededRandom()` for every replay, so a game whose chance comes from
either plays the same way again.
