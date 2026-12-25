The player comes with `daichi content add characters` (`daichi content update` brings a newer copy). It needs PixiJS 8:

```ts
import { characters } from "./content-loader/characters";

await characters.load(["<id>"]);                                         // before he is shown
const wren = characters.make("<id>", { label: "Wren", x: 200, y: 520, scale: 0.5 }); // a Container; his feet are at x, y
world.addChild(wren);                                                    // from now on he moves by himself, playing "idle"
wren.play("run");
wren.play("attack", { speed: 2 });
wren.queue("run");                                                       // once the attack is over
wren.on("daichi:signal", (e) => { /* e.signal, e.move, e.data: the hit lands now */ });
```

- He also has `wear(outfits)` (several at once; a later one covers an earlier one), `current()?.name` (the move that plays),
  `reset()` (after a jump to another place: his tail doesn't swing there), `aim(handle, x, y)`, `point(name)` and `hitsAt(x, y)`,
  all with places as `event.global` has them.
- **A game with a clock of its own** (a hit-stop, a pause) sets `wren.autoUpdate = false` and calls `wren.advance(seconds)` in its
  `update`. Else he goes on while the game stands still.
- **Use his beats.** Let the hit count when `daichi:signal` comes, not after a time you wrote in code: then the user moves the
  beat in the Animation tab, and the game goes with it.
- A beat for a sound or a spark reaches your code as `daichi:beat`:
  `wren.on("daichi:beat", (e) => { if (e.kind === "sound") sound.play(e.value); })`.
- To mirror him set `wren.scale.x = -0.5`, to colour him `wren.tint`.
