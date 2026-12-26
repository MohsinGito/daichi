import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import { Button } from "@babylonjs/gui/2D/controls/button";
import { Container } from "@babylonjs/gui/2D/controls/container";
import { Control } from "@babylonjs/gui/2D/controls/control";
import { Ellipse } from "@babylonjs/gui/2D/controls/ellipse";
import { Image } from "@babylonjs/gui/2D/controls/image";
import { TextBlock } from "@babylonjs/gui/2D/controls/textBlock";
import type { Course } from "../course";
import { type Input, STICK } from "../input";
import { button, clock, put, type Screen, words } from "./style";

/** How long (s) a word in the middle stays. */
const NEWS = 1.3;
/** How large the spot under the thumb is. */
const THUMB = 54;

/** Gems and time while one plays, a word when something happens, and what the fingers do. */
export class Hud implements Screen {
  readonly root = new Container("Hud");
  private readonly count: TextBlock;
  private readonly time: TextBlock;
  private readonly hint: TextBlock;
  private readonly news: TextBlock;
  private readonly stick: Ellipse;
  private readonly knob: Ellipse;
  private readonly jump: Ellipse;
  private bump = 0;
  private left = 0;

  constructor(
    private readonly ui: AdvancedDynamicTexture,
    private readonly course: Course,
    private readonly input: Input,
    pause: () => void,
  ) {
    ui.addControl(this.root);

    const gem = new Image("Gem", "icons/gem.svg");
    gem.width = "34px";
    gem.height = "34px";
    put(gem, "top left", 18, 16);
    this.root.addControl(gem);
    this.count = new TextBlock("Gems", "");
    words(this.count, 28);
    this.count.width = "120px";
    this.count.height = "40px";
    this.count.textHorizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    put(this.count, "top left", 58, 14);
    this.root.addControl(this.count);

    this.time = new TextBlock("Time", "0.0");
    words(this.time, 32);
    this.time.width = "160px";
    this.time.height = "44px";
    put(this.time, "top", 0, 12);
    this.root.addControl(this.time);

    const stop = Button.CreateImageOnlyButton("Pause", "icons/pause.svg");
    button(stop, "#43264f99", pause);
    stop.width = "46px";
    stop.height = "46px";
    put(stop, "top right", -14, 12);
    this.root.addControl(stop);

    this.hint = new TextBlock("Hint", "");
    this.hint.text = input.touch
      ? "Left thumb rolls, right thumb jumps"
      : "Arrows or WASD to roll, Space to jump";
    words(this.hint, 21);
    this.hint.height = "36px";
    put(this.hint, "bottom", 0, -26);
    this.root.addControl(this.hint);

    this.news = new TextBlock("News", "");
    words(this.news, 42);
    this.news.height = "60px";
    put(this.news, "middle", 0, -90);
    this.root.addControl(this.news);

    this.stick = round("Stick", STICK * 2, "#43264f40");
    this.knob = round("Thumb", THUMB, "#fff6eacc");
    this.jump = round("Jump", 92, "#43264f66");
    put(this.jump, "bottom right", -30, -30);
    const up = new Image("Up", "icons/jump.svg");
    up.width = "52px";
    up.height = "52px";
    this.jump.addControl(up);
    for (const control of [this.stick, this.knob, this.jump]) this.root.addControl(control);
    this.update(0);
  }

  say(text: string): void {
    this.news.text = text;
    this.left = NEWS;
  }

  update(dt: number): void {
    const { course, input } = this;
    const count = `${course.taken} / ${course.total}`;
    if (this.count.text !== count && dt) this.bump = 1;
    this.count.text = count;
    this.bump = Math.max(0, this.bump - dt * 5);
    this.count.scaleX = this.count.scaleY = 1 + this.bump * 0.25;
    this.time.text = clock(course.seconds);
    this.hint.isVisible = !course.rolling;
    this.left = Math.max(0, this.left - dt);
    this.news.alpha = Math.min(1, this.left / 0.4);
    this.news.isVisible = this.left > 0;

    this.jump.isVisible = input.touch;
    const { stick } = input;
    this.stick.isVisible = this.knob.isVisible = Boolean(stick);
    if (!stick) return;
    const { x, z } = input.steer;
    this.lay(this.stick, STICK * 2, stick.from.x, stick.from.y);
    this.lay(this.knob, THUMB, stick.from.x + x * STICK, stick.from.y - z * STICK);
  }

  /** Puts the middle of a round thing at a point of the page. */
  private lay(it: Ellipse, size: number, x: number, y: number): void {
    const { width, height } = this.ui.getSize();
    const [w, h] = [width / innerWidth, height / innerHeight];
    put(
      it,
      "top left",
      (x * w) / this.ui.idealRatio - size / 2,
      (y * h) / this.ui.idealRatio - size / 2,
    );
  }
}

function round(name: string, size: number, color: string): Ellipse {
  const it = new Ellipse(name);
  it.width = `${size}px`;
  it.height = `${size}px`;
  it.background = color;
  it.thickness = 0;
  it.isPointerBlocker = false;
  it.isHitTestVisible = false;
  return it;
}
