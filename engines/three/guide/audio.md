### In Three.js

Take the `sound` part: with it a sound is one line of code, and the user mixes it by hand. Tell the loader once who plays an
effect's sounds, or those are silent:

```ts
content.attach({ renderer, scene, camera, sound: (id) => sound.play(id) });
```

A sound that comes from a place in the world (an engine that passes by) is Three's own: a `PositionalAudio` on the object, with
an `AudioListener` on the camera. Give it a `name`, then Daichi notes it as `sound:<name>` when it plays. To send the part
through the same listener, so one volume counts for both: `sound.connect(listener.getInput())`.
