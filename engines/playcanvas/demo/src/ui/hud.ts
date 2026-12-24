import { type AppBase, type Asset, Color, Entity } from "playcanvas";
import type { Assets } from "../assets";
import { makeScreen, notch, PopIn } from "./screen";

const INK = new Color(0.14, 0.2, 0.31);
const CREAM = new Color(1, 0.97, 0.9);

/** What one sees while loading: how far, the score, the hearts, and a word for a good landing. */
export class Hud {
  readonly screen: Entity;
  private readonly top = new Entity("Top");
  private readonly loaded: Entity;
  private readonly score: Entity;
  private readonly praise: Entity;
  private readonly word: Entity;
  private readonly hint: Entity;
  private readonly sound: Entity;
  private hearts: Entity[] = [];
  /** How long the word for a good landing still shows, in seconds. */
  private praised = 0;

  constructor(
    app: AppBase,
    private readonly assets: Assets,
  ) {
    this.screen = makeScreen(app, "Hud", 0);

    // The whole picture is the button that lets go; it lies under everything else.
    const sea = new Entity("Tap anywhere");
    sea.addComponent("element", {
      type: "image",
      anchor: [0, 0, 1, 1],
      margin: [0, 0, 0, 0],
      opacity: 0,
      useInput: true,
    });
    sea.element?.on("mousedown", () => app.fire("ui:drop"));
    sea.element?.on("touchstart", () => app.fire("ui:drop"));
    this.screen.addChild(sea);

    this.top.addComponent("element", {
      type: "group",
      anchor: [0, 0, 1, 1],
      margin: [0, 0, 0, 0],
    });
    this.screen.addChild(this.top);

    const pill = new Entity("Loaded pill");
    pill.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.pill.id,
      width: 210,
      height: 62,
      anchor: [0, 1, 0, 1],
      pivot: [0, 1],
    });
    pill.setLocalPosition(24, -22, 0);
    this.top.addChild(pill);
    const icon = new Entity("Crate icon");
    icon.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.crate.id,
      width: 42,
      height: 42,
      anchor: [0, 0.5, 0, 0.5],
      pivot: [0, 0.5],
    });
    icon.setLocalPosition(20, 0, 0);
    pill.addChild(icon);
    this.loaded = new Entity("Loaded");
    this.loaded.addComponent("element", {
      type: "text",
      text: "0 / 6",
      fontSize: 38,
      color: CREAM,
      anchor: [0, 0.5, 0, 0.5],
      pivot: [0, 0.5],
    });
    this.loaded.setLocalPosition(76, 0, 0);
    pill.addChild(this.loaded);

    this.score = new Entity("Score");
    this.score.addComponent("element", {
      type: "text",
      text: "0",
      fontSize: 72,
      color: INK,
      anchor: [0.5, 1, 0.5, 1],
      pivot: [0.5, 1],
    });
    this.score.setLocalPosition(0, -12, 0);
    this.top.addChild(this.score);

    this.sound = new Entity("Sound");
    this.sound.addComponent("element", {
      type: "image",
      textureAsset: assets.picture["sound-on"].id,
      width: 66,
      height: 66,
      anchor: [1, 1, 1, 1],
      pivot: [1, 1],
      useInput: true,
    });
    this.sound.addComponent("button", { imageEntity: this.sound });
    this.sound.setLocalPosition(-24, -92, 0);
    this.sound.button?.on("click", () => app.fire("ui:sound"));
    this.top.addChild(this.sound);

    this.praise = new Entity("Praise");
    this.praise.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.button.id,
      width: 400,
      height: 118,
      anchor: [0.5, 0.66, 0.5, 0.66],
      pivot: [0.5, 0.5],
    });
    this.praise.addComponent("script");
    this.praise.script?.create(PopIn, { properties: { seconds: 0.3 } });
    this.screen.addChild(this.praise);
    this.word = new Entity("Praise word");
    this.word.addComponent("element", {
      type: "text",
      text: "Perfect!",
      fontSize: 58,
      color: new Color(1, 1, 1),
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
    });
    this.word.setLocalPosition(0, 6, 0);
    this.praise.addChild(this.word);

    this.hint = new Entity("Hint");
    this.hint.addComponent("element", {
      type: "image",
      textureAsset: assets.picture.pill.id,
      width: 340,
      height: 76,
      anchor: [0.5, 0, 0.5, 0],
      pivot: [0.5, 0],
    });
    this.hint.setLocalPosition(0, 36, 0);
    this.screen.addChild(this.hint);
    const how = new Entity("Hint words");
    how.addComponent("element", {
      type: "text",
      text: "Tap to let go",
      fontSize: 42,
      color: CREAM,
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
    });
    this.hint.addChild(how);

    for (const { element } of [this.loaded, this.score, this.word, how])
      if (element) element.font = assets.font as never;
  }

  show(hearts: number, hint: boolean) {
    this.screen.enabled = true;
    this.praise.enabled = false;
    this.hint.enabled = hint;
    for (const heart of this.hearts) heart.destroy();
    this.hearts = Array.from({ length: hearts }, (_, i) => {
      const heart = new Entity("Heart");
      heart.addComponent("element", {
        type: "image",
        textureAsset: this.assets.picture.heart.id,
        width: 60,
        height: 60,
        anchor: [1, 1, 1, 1],
        pivot: [1, 1],
      });
      heart.setLocalPosition(-24 - i * 64, -22, 0);
      this.top.addChild(heart);
      return heart;
    });
  }

  hide() {
    this.screen.enabled = false;
  }

  set({
    loaded,
    of,
    score,
    hearts,
  }: {
    loaded: number;
    of: number;
    score: number;
    hearts: number;
  }) {
    if (this.loaded.element) this.loaded.element.text = `${loaded} / ${of}`;
    if (this.score.element) this.score.element.text = String(score);
    this.hearts.forEach((heart, i) => {
      picture(heart, this.assets.picture[i < hearts ? "heart" : "heart-lost"]);
    });
  }

  set muted(on: boolean) {
    picture(this.sound, this.assets.picture[on ? "sound-off" : "sound-on"]);
  }

  /** A word in the middle of the picture, for a moment. */
  say(word: string) {
    if (this.word.element) this.word.element.text = word;
    this.praise.enabled = false;
    this.praise.enabled = true;
    this.praised = 0.9;
  }

  /** They know how to let go now. */
  dropped() {
    this.hint.enabled = false;
  }

  update(dt: number) {
    this.top.setLocalPosition(0, -notch(this.screen), 0);
    this.praised -= dt;
    if (this.praised < 0) this.praise.enabled = false;
  }
}

function picture({ element }: Entity, asset: Asset) {
  if (element) element.textureAsset = asset.id;
}
