A literal in code can still be nudged by hand; it just has no words, range or presets.

The game reads it through its content loader (`daichi content add` copies it
in the first time; the `daichi-content` skill):

```ts
import { content } from "./content-loader";
const player = content.config("player");          // player.tuning.json's values: the same object all run
body.setVelocityX(dir * player.run.speed);         // read at the time of use, so it's always current
content.onConfigChange(() => this.rebuildPool());   // re-read what you copied at boot
```

Strict TypeScript wants to know its shape: `content.config<{ run: { speed: number } }>("player")`. A value copied into
a field at boot (a pool size, a tilemap) is re-read in `onConfigChange`.

Daichi seeds `Math.random` and Phaser's `Math.RND` for every replay, so a game whose chance comes from either plays the
same way again.
