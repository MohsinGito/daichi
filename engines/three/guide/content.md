### In Three.js

| File | Code |
|---|---|
| `<id>.screen.json` | `content.screen("shop", data)` |
| `<id>.actor.json` | `content.actor("hero", props)` |
| `<id>.feel.json` | `content.feel("crit", target, values)` |
| `<id>.tuning.json` | `content.config("player")` |
| `<id>.rig.json` | `characters.make("hero")` |
| `kit/` | `content.theme` |

**There are no scene files**: the loader doesn't read `<id>.scene.json`. A level is laid out in code, or comes as one
model; the things that stand in it are actors (the `daichi-play` skill).

The loader is told once what the game draws with, and takes no scene: screens are drawn
over the canvas, an actor is an `Object3D` the code adds where it likes.

```ts
content.attach({ renderer, scene, camera });
const shop = content.screen("shop", { coins: 120 });
const hero = content.actor("hero");
scene.add(hero);
content.feel("crit", hero, { amount: 25 });
```

```ts
shop.on("buy", () => buy());                // a node with "bind": "buy" was tapped
shop.set({ coins: 90 });                    // new data, updated in place
shop.close();

const player = content.config("player");    // player.tuning.json's values, kept current
const step = (dt: number) => { hero.position.x += player.run.speed * dt; }; // read at the time of use

let last = 0;
renderer.setAnimationLoop((now) => {
  const dt = content.update((now - last) / 1000); // game time: 0 in a hitstop, less in slow motion
  last = now;
  step(dt);
  renderer.render(scene, camera);
});
```

- Screens lie in a layer the loader puts last in the element that holds the canvas. A label of your own page that
  should be under an open popup stands in that same element, without a `z-index`.
- `content.attach` comes before the first `screen` or `feel`. `unit` in it is how many pixels of art are one unit of the
  world (100 when left out); a picture's size and an effect's distances go by it.
- Without `content.update(dt)` in the frame, a hitstop or slow motion only holds the effect, not the game.
- In an actor, `mesh` is a model (`"model": "models/tree.glb"`, a path in the served folder) or a `primitive` (`box`,
  `sphere`, `plane`, `cylinder`, `capsule`: 1 high, sized with `transform.scale`) with a `material` (`color`,
  `roughness`, `metalness`, `emissive`, `opacity`, `flat`, `unlit`). `light` is `directional`, `point` or `ambient`.
  `slice` and `stack` are for screens only.
- `content.actor` builds a new object each time. A model in it comes a moment later; the object is there at once.
