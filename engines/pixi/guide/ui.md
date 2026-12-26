## Screens, in PixiJS

A screen is a `Container` over the world, laid out in units of its own and scaled as a whole, so its text and buttons keep
their size on every phone:

```ts
import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";

/** What all letters of the screens share. Size and colour stand at each text, so the user can change them there. */
export const letters: TextStyleOptions = { fontFamily: ["Trebuchet MS", "sans-serif"], fontWeight: "bold" };

export class Button extends Container {
  constructor(word: string, press: () => void) {
    super({ label: word, eventMode: "static", cursor: "pointer" });
    const back = new Graphics().roundRect(-130, -44, 260, 88, 30).fill("#7d9a24");
    this.addChild(back, new Text({ text: word, style: { ...letters, fontSize: 40, fill: "#f6e3bd" }, anchor: 0.5 }));
    this.on("pointertap", press);
  }
}

export class Shop extends Container {
  constructor(buy: () => void) {
    super({ label: "Shop" });
    const buyButton = new Button("Buy", buy);
    buyButton.position.set(0, 118); // a plain number: the user can drag it
    this.addChild(new Graphics({ label: "Board" }).roundRect(-300, -210, 600, 420, 36).fill("#14183a"), buyButton);
  }

  /** 720 units fit the shorter side of every screen; the middle of the shop is the middle of it. */
  fit(width: number, height: number): void {
    this.scale.set(Math.min(1, Math.min(width, height) / 720));
    this.position.set(width / 2, height / 2);
  }
}
```

- Place a screen's parts from its middle or from an edge, once, with plain numbers; what sticks to the right edge is set in `fit`.
- A button for a thumb is at least 88 units high here. `@pixi/ui` has sliders, lists, inputs and buttons that are ready.
- A press on a button also reaches the stage below: `e.stopPropagation()` in its `pointerdown` when the stage listens too.
- A phone's notch: in `index.html` put `viewport-fit=cover` in the viewport tag and `:root { --top: env(safe-area-inset-top, 0px) }`
  in the style; `parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--top"))` is what to keep free.
- A web font must be there before the first `Text` is made: `await Assets.load("fonts/Baloo.woff2")`.
