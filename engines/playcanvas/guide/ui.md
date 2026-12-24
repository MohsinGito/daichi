## In PlayCanvas

Two ways. **Elements** are entities, so the user finds them in the list, picks them and changes them by hand. **HTML over the
canvas** is quicker for long texts and forms; Daichi doesn't see into it.

```ts
const hud = new Entity("Hud");
hud.addComponent("screen", {
  screenSpace: true,
  referenceResolution: new Vec2(1280, 720), // laid out as if the window were this big
  scaleMode: SCALEMODE_BLEND,
  scaleBlend: 0.5, // halfway between following the width and the height
});
app.root.addChild(hud);

const play = new Entity("Play");
play.addComponent("element", {
  type: "image",
  textureAsset: button.id,
  width: 380,
  height: 126,
  anchor: [0.5, 0, 0.5, 0], // left, bottom, right, top of the parent, from 0 to 1
  pivot: [0.5, 0.5],
  useInput: true, // without it no tap is heard
});
play.addComponent("button", { imageEntity: play });
play.setLocalPosition(0, 150, 0); // from the anchor, up is more
play.button?.on("click", () => app.fire("ui:play"));
hud.addChild(play);
```

- **On a tall phone** (375 × 667) that screen is about 720 wide and 1280 high: what sits left, right and in the middle of
  the top has to fit in 720. Anchor things to the edge they belong to.
- **Text** needs a font. `CanvasFont` draws any font of the page, once it is there, with no tool in between:

  ```ts
  await document.fonts.load("600 64px Fredoka");
  const font = new CanvasFont(app, { fontName: "Fredoka", fontWeight: "600", fontSize: 96, color: Color.WHITE });
  font.createTextures("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 !?.,:/");
  title.element.font = font;
  ```

  It has no outline and no shadow (`outlineThickness` does nothing with it): put a panel behind the words, or make a logo a picture.
- An element with two different anchors on an axis stretches, and takes `margin: [0, 0, 0, 0]` instead of a size.
- **A tap anywhere** is an image over the whole screen with `opacity: 0` and `useInput: true`, the first child, so the buttons
  lie over it. Listen for both `mousedown` and `touchstart` on it to hear the press itself; `click` comes at the end.
- **The notch**: `env(safe-area-inset-top)` in a CSS variable of the page, read with `getComputedStyle`, times
  `devicePixelRatio`, divided by `hud.screen.scale`.
- Hide a screen with `hud.enabled = false`: nothing in it is drawn or hears a tap.
