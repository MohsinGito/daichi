### In Phaser

| File | Code |
|---|---|
| `<id>.scene.json` | `content.scene(scene, "hall")` |
| `<id>.screen.json` | `content.screen(scene, "shop", data)` |
| `<id>.actor.json` | `content.actor(scene, "hero", x, y)` |
| `<id>.feel.json` | `content.feel(scene, "crit", target, values)` |
| `<id>.tuning.json` | `content.config("player")` |
| `<id>.rig.json` | `characters.add(scene, "hero", x, y)` |
| `kit/` | `content.theme` |

What plain code draws can still be nudged by its literals.

```ts
import { content } from "./content-loader";

const shop = content.screen(this, "shop", { coins: 120 }); // fixed to the camera, above the world
shop.on("buy", () => this.buy());                           // a node with "bind": "buy" was tapped
shop.set({ coins: 90 });                                    // new data, updated in place
shop.close();

const hero = content.actor(this, "hero", 200, 300); // a real Phaser object: move it, tween it, add physics
content.feel(this, "crit", hero, { amount: 25 });   // plays on the object (or a point)

const player = content.config("player");            // player.tuning.json's values, kept current
body.setVelocityX(dir * player.run.speed);          // read at the time of use
```

**A scene file.** A scene is the same node tree, placed with `transform`, with the layers it draws in order and the camera's
view. It places actors, so a unit used in many places is one file; code finds what it placed by name.

```json
{ "layers": ["floor", "units"], "camera": { "size": [720, 1280] }, "root": { "name": "Hall", "type": "group", "children": [
  { "name": "Floor", "type": "sprite", "image": "tiles/floor.png", "layer": "floor" },
  { "name": "Hero", "actor": "hero", "layer": "units", "transform": { "pos": [360, 900] } }
] } }
```

```ts
const hall = content.scene(this, "hall");
const hero = hall.get("Hero");   // the placed actor: add input, physics, tweens
```

`get` gives nothing when the name isn't there, so strict TypeScript wants a check before you use it. A character
placed in it is `characters.of(hall.get("Hero"))`.
