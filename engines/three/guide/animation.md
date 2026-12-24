The player comes with the content loader (`daichi content add characters`, or `daichi content update` for an older copy):

```ts
import { characters } from "<loader>/characters";

await characters.load(["<id>"]);
const wren = characters.make("<id>", 0.01); // an Object3D, feet at its origin; units of the world per pixel of its art
scene.add(wren);
wren.play("run");                            // each frame: wren.update(dt)
wren.addEventListener("daichi:signal", (e) => { /* e.signal, e.move, e.data */ });
```

It has `play(name, { loop, mix })`, `queue(name)`, `wear(outfits)` (several at once: a hat from one, a coat from another; a later
one covers an earlier one), and the beats fire on it. It is flat, in the XY plane, facing +z: turn it to the camera when the
camera moves around. A 3D model with clips of its own (a `.glb`) is played with Three's `AnimationMixer`, not with this.
