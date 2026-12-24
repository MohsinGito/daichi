import { type AppBase, Color, Entity } from "playcanvas";
import type { Assets } from "../assets";
import { makeScreen, PopIn } from "./screen";

const INK = new Color(0.14, 0.2, 0.31);

export interface Outcome {
  title: string;
  stars: number;
  score: number;
  /** What the button says. */
  next: string;
}

/** How it went, with one button to go on. */
export class Result {
  readonly screen: Entity;
  private readonly panel: Entity;
  private readonly title: Entity;
  private readonly score: Entity;
  private readonly next: Entity;
  private readonly stars: Entity[];

  constructor(
    app: AppBase,
    private readonly assets: Assets,
  ) {
    this.screen = makeScreen(app, "Result", 2);
    this.panel = new Entity("Panel");
    this.panel.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.panel.id,
      width: 560,
      height: 520,
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
      useInput: true,
    });
    this.panel.addComponent("script");
    this.panel.script?.create(PopIn, { properties: { seconds: 0.45 } });
    this.screen.addChild(this.panel);

    this.title = new Entity("Result title");
    this.title.addComponent("element", {
      type: "text",
      text: "All aboard!",
      fontSize: 62,
      color: INK,
      anchor: [0.5, 1, 0.5, 1],
      pivot: [0.5, 0.5],
    });
    this.title.setLocalPosition(0, -84, 0);
    this.panel.addChild(this.title);

    this.stars = [-1, 0, 1].map((side) => {
      const star = new Entity("Star");
      star.addComponent("element", {
        type: "image",
        textureAsset: assets.picture.star.id,
        width: 124,
        height: 124,
        anchor: [0.5, 1, 0.5, 1],
        pivot: [0.5, 0.5],
      });
      star.setLocalPosition(side * 138, side === 0 ? -192 : -210, 0);
      star.addComponent("script");
      star.script?.create(PopIn, { properties: { wait: 0.45 + (side + 1) * 0.16 } });
      this.panel.addChild(star);
      return star;
    });

    this.score = new Entity("Result score");
    this.score.addComponent("element", {
      type: "text",
      text: "0 points",
      fontSize: 48,
      color: new Color(0.56, 0.38, 0.22),
      anchor: [0.5, 1, 0.5, 1],
      pivot: [0.5, 0.5],
    });
    this.score.setLocalPosition(0, -312, 0);
    this.panel.addChild(this.score);

    const button = new Entity("Next");
    button.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.button.id,
      width: 344,
      height: 114,
      anchor: [0.5, 0, 0.5, 0],
      pivot: [0.5, 0.5],
      useInput: true,
    });
    button.addComponent("button", { imageEntity: button });
    button.setLocalPosition(0, 92, 0);
    button.button?.on("click", () => app.fire("ui:next"));
    this.panel.addChild(button);
    this.next = new Entity("Next label");
    this.next.addComponent("element", {
      type: "text",
      text: "Next ship",
      fontSize: 46,
      color: new Color(1, 1, 1),
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
    });
    this.next.setLocalPosition(0, 6, 0);
    button.addChild(this.next);

    for (const { element } of [this.title, this.score, this.next])
      if (element) element.font = assets.font as never;
  }

  show({ title, stars, score, next }: Outcome) {
    if (this.title.element) this.title.element.text = title;
    if (this.score.element) this.score.element.text = `${score} points`;
    if (this.next.element) this.next.element.text = next;
    this.stars.forEach(({ element }, i) => {
      if (element) element.textureAsset = this.assets.picture[i < stars ? "star" : "star-empty"].id;
    });
    this.screen.enabled = true;
  }

  hide() {
    this.screen.enabled = false;
  }
}
