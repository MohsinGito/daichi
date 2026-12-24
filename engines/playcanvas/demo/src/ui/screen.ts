import { type AppBase, Entity, SCALEMODE_BLEND, Script, Vec2 } from "playcanvas";

/** A layer of the user interface, over the picture. It is laid out as if the window were 1280 × 720. */
export function makeScreen(app: AppBase, name: string, priority: number): Entity {
  const screen = new Entity(name);
  screen.addComponent("screen", {
    screenSpace: true,
    referenceResolution: new Vec2(1280, 720),
    scaleMode: SCALEMODE_BLEND,
    scaleBlend: 0.5,
    priority,
  });
  app.root.addChild(screen);
  return screen;
}

/** How far the phone's notch reaches into the page, in the screen's own px. */
export function notch(screen: Entity): number {
  const css = getComputedStyle(document.documentElement).getPropertyValue("--notch");
  return (Number.parseFloat(css) * devicePixelRatio) / (screen.screen?.scale ?? 1) || 0;
}

/** Grows into its place with a little too much, once each time it is shown. */
export class PopIn extends Script {
  static scriptName = "pop-in";

  /** How long it takes, in seconds. */
  seconds = 0.4;
  /** How long it waits first. */
  wait = 0;
  private time = 0;

  initialize() {
    this.on("enable", () => this.again());
    this.again();
  }

  again() {
    this.time = 0;
    this.entity.setLocalScale(0.001, 0.001, 1);
  }

  update(dt: number) {
    if (this.time >= this.seconds + this.wait) return;
    this.time += dt;
    const t = Math.min(1, Math.max(0, (this.time - this.wait) / this.seconds)) - 1;
    const size = Math.max(0.001, 1 + 2.7 * t ** 3 + 1.7 * t ** 2);
    this.entity.setLocalScale(size, size, 1);
  }
}

/** Grows and shrinks a little, to say "press me". */
export class Breathe extends Script {
  static scriptName = "breathe";

  /** How much bigger it gets: 0.05 is a twentieth. */
  by = 0.05;
  private time = 0;

  update(dt: number) {
    this.time += dt;
    const size = 1 + Math.sin(this.time * 4) * this.by;
    this.entity.setLocalScale(size, size, 1);
  }
}
