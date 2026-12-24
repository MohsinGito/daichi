In Babylon.js code a number in the line that places a thing can be changed by hand (`bridge.position = new Vector3(0, 0, 7)`). One the
code reckons with (a speed, a jump, how near) can't: that one goes in such a file.

The game imports it, and reads it where it is used. Daichi puts a new value into the same object while the game runs:

```ts
import { values as settings } from "./settings.tuning.json"; // "resolveJsonModule": true in tsconfig.json

const { push, topSpeed } = settings.marble; // inside the step, not once at the start
speed.x += steer.x * push * dt;
```

What was made from a number at the start (a mesh's size, how many gems, the gravity of a scene) is a copy: set it again on each
picture, or say in the knob's `says` that it counts from the next start.
