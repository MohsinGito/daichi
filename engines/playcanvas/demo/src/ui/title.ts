import { type AppBase, Color, Entity } from "playcanvas";
import type { Assets } from "../assets";
import { Breathe, makeScreen, PopIn } from "./screen";

/** The first screen: the name of the game, and a tap that starts it. */
export class Title {
  readonly screen: Entity;
  private readonly best: Entity;

  constructor(app: AppBase, assets: Assets) {
    this.screen = makeScreen(app, "Title", 1);

    const name = new Entity("Game name");
    name.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.logo.id,
      width: 620,
      height: 217,
      anchor: [0.5, 1, 0.5, 1],
      pivot: [0.5, 0.5],
    });
    name.setLocalPosition(0, -148, 0);
    name.addComponent("script");
    name.script?.create(PopIn, { properties: { seconds: 0.6 } });
    this.screen.addChild(name);

    const start = new Entity("Start");
    start.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.button.id,
      width: 380,
      height: 126,
      anchor: [0.5, 0, 0.5, 0],
      pivot: [0.5, 0.5],
      useInput: true,
    });
    start.addComponent("button", { imageEntity: start });
    start.setLocalPosition(0, 150, 0);
    start.button?.on("click", () => app.fire("ui:start"));
    start.addComponent("script");
    start.script?.create(Breathe, { properties: { by: 0.04 } });
    this.screen.addChild(start);
    const label = new Entity("Start label");
    label.addComponent("element", {
      type: "text",
      text: "Load a ship",
      fontSize: 50,
      color: new Color(1, 1, 1),
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
    });
    label.setLocalPosition(0, 6, 0);
    if (label.element) label.element.font = assets.font as never;
    start.addChild(label);

    this.best = new Entity("Best");
    this.best.addComponent("element", {
      type: "text",
      text: "Best day: 0",
      fontSize: 34,
      color: new Color(1, 0.97, 0.9),
      anchor: [0.5, 0, 0.5, 0],
      pivot: [0.5, 0.5],
    });
    this.best.setLocalPosition(0, 52, 0);
    if (this.best.element) this.best.element.font = assets.font as never;
    this.screen.addChild(this.best);
  }

  show(best: number) {
    this.screen.enabled = true;
    this.best.enabled = best > 0;
    if (this.best.element) this.best.element.text = `Best day: ${best}`;
  }

  hide() {
    this.screen.enabled = false;
  }
}
