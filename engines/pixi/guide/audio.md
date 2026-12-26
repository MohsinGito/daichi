### In PixiJS

PixiJS has no sound. Take the `sound` part (`daichi content add sound`): a sound is then one line, in the place where the thing happens, and the user mixes
them all by hand. Nothing needs to be connected:

```ts
import { sound } from "./content-loader/sound";
sound.play("coin");
```

A game that already plays with `@pixi/sound` or Howler can go on with it: Daichi pauses it and notes what plays, but its volumes
are then only in the code. A `sound` beat in a character's move is played by your code: see `daichi-animation`.
