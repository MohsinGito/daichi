A number that stands in code where a thing is made can be changed by hand in Scene view and in the Inspector. It has no
words, range or presets there: one the user should reach goes in a tuning file.

The game imports the file, and nothing else is needed. While it runs, Daichi puts each new number into that same object:

```ts
import { values as crane } from "./tuning/crane.tuning.json";

update(dt: number) {
  this.swing += dt / crane.swing.seconds; // read at the time of use, so it's always current
}
```

What was made from a number once (a body's `friction`, a light's `intensity`) keeps the old one: set it again each frame, as
with `app.systems.rigidbody?.gravity.set(0, -crane.heavy, 0)`, or give the knob `"apply": "scene"`.

Daichi seeds `Math.random` for every replay, and PlayCanvas's `math.random` goes by it, so chance from either plays the same way again.
