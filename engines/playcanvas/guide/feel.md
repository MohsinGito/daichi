## In PlayCanvas

There are no effect files here: an effect is code. Keep all of them in one file, each a function with a place
(`effects.splash(x)`), so a Scenario can play one by itself.

```ts
const dust = new Entity("Dust");
dust.addComponent("particlesystem", {
  numParticles: 26,
  lifetime: 0.6,
  rate: 0, // all at once
  loop: false,
  autoPlay: false,
  emitterExtents: new Vec3(1.1, 0.05, 0.6),
  colorMap: puff.resource,
  blendType: BLEND_NORMAL,
  scaleGraph: new Curve([0, 0.12, 1, 0.42]), // at the start of its life 0.12 m, at the end 0.42 m
  alphaGraph: new Curve([0, 0.65, 1, 0]),
});
app.root.addChild(dust);

dust.setPosition(x, y, z);
dust.particlesystem?.reset();
dust.particlesystem?.play();
```

- Its numbers stay here, not in a tuning file: the user picks "Dust" in Scene view and changes them by hand.
- **A squash** goes on the entity with the picture, a child of the one with the body: physics doesn't follow a scale.
- **A shake** is the camera's: keep where it should be apart from how far the shake moves it, or it wanders off.
- **Slow motion** is `app.timeScale = 0.2`; the `dt` you get is slowed as well, so count the way back by `performance.now()`.
- **A pop-in** is a small script that sets the scale over a third of a second, and starts again on its `enable` event.
