## In PixiJS

There are no effect files here: a moment is a function of your view, called when the rules say something happened. Give it the
seconds of the game's own `update`, not `setTimeout`: then it stops with the game, and a Scenario shows it the same each time.

```ts
import { Container, Sprite, type Texture } from "pixi.js";

/** Dots that burst out and are gone. */
export class Sparks extends Container {
  private flights: { dot: Sprite; vx: number; vy: number; left: number }[] = [];

  burst(texture: Texture, x: number, y: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const way = (i / count) * Math.PI * 2;
      const dot = this.addChild(new Sprite({ texture, x, y, anchor: 0.5, scale: 0.3 }));
      this.flights.push({ dot, vx: Math.cos(way) * 240, vy: Math.sin(way) * 240, left: 0.5 });
    }
  }

  update(seconds: number): void {
    for (const f of this.flights) {
      f.left -= seconds;
      f.dot.x += f.vx * seconds;
      f.dot.y += f.vy * seconds;
      f.dot.alpha = Math.max(0, f.left * 2);
      if (f.left <= 0) f.dot.destroy();
    }
    this.flights = this.flights.filter((f) => f.left > 0);
  }
}
```

- **Shake:** move the world, not the screens: `world.y = base + Math.sin(time * 70) * shake * 26`, while `shake` runs down to 0.
- **Flash:** `sprite.tint` only darkens. To flash white, lay a white `Graphics` over it with `blendMode = "add"`, or use `ColorMatrixFilter`.
- **Squash:** `scale` around the `anchor` (0.5, 1 for feet); with GSAP `gsap.from(sprite.scale, { x: 1.3, y: 0.7, duration: 0.2 })`.
- **Hit-stop and slow motion:** give the rules and the view fewer seconds for a moment, in the one place that calls `update`.
- How strong, how long and how many are numbers for a tuning file: the user sees each change at once.
