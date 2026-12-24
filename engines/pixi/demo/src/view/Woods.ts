/** The night around him: the sky, the woods in layers that pass at their own speed, the ground. */
import { Container, FillGradient, Graphics, Sprite, TilingSprite } from "pixi.js";
import { type ArtName, art, COLOR } from "./art";

interface Layer {
  name: ArtName;
  /** How fast it passes: 1 is the ground's. */
  pace: number;
  /** How far its foot is under the ground's top. */
  sinks: number;
  /** Its trees go out of the view, however high that is. */
  tall?: boolean;
}
const LAYERS: Layer[] = [
  { name: "woods-far", pace: 0.08, sinks: 10 },
  { name: "woods-mid", pace: 0.2, sinks: 16 },
  { name: "woods-near", pace: 0.45, sinks: 24, tall: true },
];

export class Woods extends Container {
  readonly ferns = new TilingSprite({ label: "ferns", texture: art.ferns, height: 170 });
  private readonly sky = new Graphics({ label: "sky" });
  private readonly moon = new Sprite({ label: "moon", texture: art.moon, anchor: 0.5 });
  private readonly layers = LAYERS.map((layer) => ({
    ...layer,
    strip: new TilingSprite({ label: layer.name, texture: art[layer.name] }),
  }));
  private readonly soil = new Graphics({ label: "soil" });
  private readonly ground = new TilingSprite({ label: "ground", texture: art.ground, height: 238 });

  constructor() {
    super({ label: "woods" });
    const strips = this.layers.map((l) => l.strip);
    this.addChild(this.sky, this.moon, ...strips, this.soil, this.ground);
  }

  /** Fills a view of this size, with the ground's top at `top`. */
  fit(width: number, height: number, top: number): void {
    const night = new FillGradient({
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: COLOR.night },
        { offset: 0.55, color: 0x3d3f86 },
        { offset: 0.8, color: 0x8a6fae },
      ],
    });
    this.sky.clear().rect(0, 0, width, height).fill(night);
    for (let i = 0; i < 70; i++) {
      const [x, y] = [(i * 0.618034) % 1, (i * 0.381966 * 1.7) % 1];
      this.sky.circle(x * width, y * top * 0.7, 1 + (i % 3)).fill({ color: 0xfff6d8, alpha: 0.6 });
    }
    this.moon.position.set(width * 0.74, top * 0.27);
    for (const { strip, sinks, tall } of this.layers) {
      const { height } = strip.texture;
      const scale = tall ? Math.max(1, (top + sinks) / (height - 2)) : 1;
      // Without its outermost pixels: the picture repeats upwards too, and its foot would show there.
      strip.setSize(width, (height - 2) * scale);
      strip.tileScale.set(scale);
      strip.tilePosition.y = -scale;
      strip.y = top + sinks - strip.height;
    }
    this.soil
      .clear()
      .rect(0, top + 60, width, height)
      .fill(0x3a2620);
    this.ground.width = width;
    this.ground.y = top - 12;
    this.ferns.width = width;
    this.ferns.y = height - 120;
  }

  /** Shows the woods `x` px along the way. */
  pass(x: number): void {
    for (const { strip, pace } of this.layers) strip.tilePosition.x = -x * pace;
    this.ground.tilePosition.x = -x;
    this.ferns.tilePosition.x = -x * 1.35;
  }
}
