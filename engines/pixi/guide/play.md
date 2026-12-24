## A place, in PixiJS

A place is a `Container` you call the world, filled from data. Everything in it stands where the data says; only the world moves.

```ts
// src/level.ts: what stands where. "Move the third rock" is one line to find.
export const ROCKS = [
  { x: 300, y: 520, scale: 1 },
  { x: 940, y: 520, scale: 0.7 },
];
```

```ts
// src/view/World.ts
import { Assets, Container, Sprite, TilingSprite } from "pixi.js";
import { ROCKS } from "../level";

export class World extends Container {
  private readonly hills = new TilingSprite({ label: "Hills", texture: Assets.get("art/hills.png"), height: 300 });
  /** Its 0, 0 is the start of the level. */
  private readonly ground = new Container({ label: "Ground" });

  constructor() {
    super({ label: "World" });
    this.addChild(this.hills, this.ground);
    for (const at of ROCKS)
      this.ground.addChild(new Sprite({ label: "Rock", texture: Assets.get("art/rock.png"), anchor: 0.5, ...at }));
  }

  /** At least 960 × 540 of the world are seen on every screen, and more where there is room. */
  fit(width: number, height: number): void {
    this.scale.set(Math.min(width / 960, height / 540));
    this.hills.width = width / this.scale.x;
  }

  /** The camera: the world goes the other way, and what is far away goes slower. */
  look(x: number): void {
    this.ground.x = -x;
    this.hills.tilePosition.x = -x * 0.3;
  }
}
```

- A level that is long or has many things reads best as rows of letters (`"..c..c..S.."`), with a table of what each letter is.
- **To show a place** there is a Scenario that starts the game there: `game.start({ way: 0.5 })`.
- In Scene view the user drags a thing that its own line places with plain numbers. One placed from a list like `ROCKS` is
  changed in the list, by you or in code: so the things a user will want to move one by one are made one by one.
