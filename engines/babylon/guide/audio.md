### In Babylon.js

Babylon's own sound (`AudioV2`) plays the files; keep it in one small module, so an event has one name and one loudness:

```ts
import { CreateAudioEngineAsync } from "@babylonjs/core/AudioV2/webAudio/webAudioEngine";

const audio = await CreateAudioEngineAsync({ disableDefaultUI: true });
const jump = await audio.createSoundAsync("jump", "sounds/jump.mp3", { maxInstances: 4 });
jump.playbackRate = 1.2;     // higher
jump.play({ volume: 0.8 });
```

- Start the game without waiting for it. A page is silent until the first touch: `play()` the music as soon as it is loaded, and it
  begins by itself then. `audio.unlockAsync()` isn't needed.
- A loop (`{ loop: true }`) that is always there, with its `volume` moved, sounds better than one that starts and stops.
- Daichi notes each file that plays by its name: `sound:jump`.
