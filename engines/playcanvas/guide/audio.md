### In PlayCanvas

A sound is an asset, and plays from a slot of a `sound` component. One entity can hold every sound of the game:

```ts
const pop = new Asset("pop", "audio", { url: "sounds/pop.wav" }); // loaded with the others, before the game starts
const sounds = new Entity("Sounds");
sounds.addComponent("sound", { positional: false, volume: 1 }); // this volume is all of them
sounds.sound?.addSlot("pop", { asset: pop.id, volume: 0.6, overlap: true }); // may sound again before it is over
sounds.sound?.addSlot("music", { asset: music.id, volume: 0.3, loop: true });
app.root.addChild(sounds);

sounds.sound?.play("pop");
```

- `slot.pitch = 1.1` before `play` makes the same clip sound new each time.
- The user can change each slot's volume and pitch by hand: pick "Sounds" in Scene view.
- A sound from a place in the world (an engine that passes by): the component on that entity with `positional: true`, and an
  `audiolistener` component on the camera.
- With your own list of systems, the game needs `SoundComponentSystem`, `AudioHandler` and `options.soundManager = new SoundManager()`.
