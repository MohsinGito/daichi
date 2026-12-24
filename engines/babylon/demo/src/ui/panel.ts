import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import { Button } from "@babylonjs/gui/2D/controls/button";
import { Container } from "@babylonjs/gui/2D/controls/container";
import { Rectangle } from "@babylonjs/gui/2D/controls/rectangle";
import { TextBlock } from "@babylonjs/gui/2D/controls/textBlock";
import type { Game, Result } from "../game";
import { Stars } from "./stars";
import { button, CORAL, card, clock, INK, put, type Screen, TEAL, words } from "./style";

/** How a course went: its stars, one after the other, and where to go from here. */
export class ResultPanel implements Screen {
  readonly root = new Container("Result");
  private readonly stars = new Stars(74);
  private readonly panel = new Rectangle("Panel");
  private seconds = 0;
  private shown = 0;

  constructor(
    ui: AdvancedDynamicTexture,
    private readonly game: Game,
    private readonly result: Result,
  ) {
    ui.addControl(this.root);
    card(this.panel);
    this.panel.width = "380px";
    this.panel.height = "346px";
    this.root.addControl(this.panel);

    const name = new TextBlock("Course", result.name);
    words(name, 30, INK);
    name.height = "44px";
    put(name, "top", 0, 18);
    this.panel.addControl(name);
    put(this.stars.root, "top", 0, 66);
    this.panel.addControl(this.stars.root);

    const { seconds, par, taken, total } = result;
    const time = new TextBlock("Time", `Time ${clock(seconds)}`);
    words(time, 22, INK);
    time.height = "30px";
    put(time, "top", 0, 154);
    this.panel.addControl(time);
    const says = new TextBlock("Says", "");
    says.text =
      taken < total
        ? `Gems ${taken} of ${total}: take them all for a star`
        : seconds > par
          ? `Under ${clock(par)} earns the last star`
          : "All the gems, and quick!";
    words(says, 16, "#8a6a93");
    says.height = "26px";
    put(says, "top", 0, 182);
    this.panel.addControl(says);

    const next = Button.CreateSimpleButton("Next", result.next ? "Next course" : "All courses");
    button(next, CORAL, () => game.next());
    next.width = "300px";
    next.height = "52px";
    put(next, "bottom", 0, -74);
    this.panel.addControl(next);
    const again = Button.CreateSimpleButton("Again", "Again");
    button(again, TEAL, () => game.again());
    again.width = "144px";
    again.height = "42px";
    put(again, "bottom", -78, -20);
    this.panel.addControl(again);
    const home = Button.CreateSimpleButton("Courses", "Courses");
    button(home, "#8a5bd6", () => game.title());
    home.width = "144px";
    home.height = "42px";
    put(home, "bottom", 78, -20);
    this.panel.addControl(home);
    this.update(0);
  }

  /** The panel comes in, then a star every now and then. */
  update(dt: number): void {
    this.seconds += dt;
    const { seconds, stars, result } = this;
    const come = Math.min(1, seconds / 0.3);
    this.panel.scaleX = this.panel.scaleY = 0.8 + 0.2 * bounce(come);
    this.panel.alpha = come;
    for (let i = 0; i < result.stars; i++) {
      const since = seconds - 0.4 - i * 0.35;
      if (since < 0) break;
      if (this.shown <= i) {
        this.shown = i + 1;
        stars.earn(i);
        this.game.sounds.play("star", { pitch: 1 + i * 0.12 });
      }
      stars.grow(i, 1 + 0.5 * Math.max(0, 1 - since / 0.25));
    }
  }

  /** Whether everything on it is there. */
  get still(): boolean {
    return this.seconds > 0.4 + this.result.stars * 0.35 + 0.3;
  }
}

/** While the game stands still. */
export class PausePanel implements Screen {
  readonly root = new Container("Pause");

  constructor(ui: AdvancedDynamicTexture, game: Game) {
    this.root.background = "#43264f88";
    ui.addControl(this.root);
    const panel = new Rectangle("Panel");
    card(panel);
    panel.width = "300px";
    panel.height = "296px";
    this.root.addControl(panel);
    const name = new TextBlock("Paused", "Paused");
    words(name, 30, INK);
    name.height = "44px";
    put(name, "top", 0, 18);
    panel.addControl(name);

    const go = Button.CreateSimpleButton("Go on", "Go on");
    button(go, CORAL, () => game.resume());
    go.width = "240px";
    go.height = "50px";
    put(go, "top", 0, 72);
    panel.addControl(go);
    const again = Button.CreateSimpleButton("Start over", "Start over");
    button(again, TEAL, () => game.again());
    again.width = "240px";
    again.height = "50px";
    put(again, "top", 0, 132);
    panel.addControl(again);
    const home = Button.CreateSimpleButton("Courses", "Courses");
    button(home, "#8a5bd6", () => game.title());
    home.width = "176px";
    home.height = "50px";
    put(home, "top", -32, 192);
    panel.addControl(home);
    const icon = () => `icons/sound-${game.sounds.on ? "on" : "off"}.svg`;
    const sound = Button.CreateImageOnlyButton("Sound", icon());
    button(sound, "#8a6a93", () => {
      game.sounds.on = !game.sounds.on;
      if (sound.image) sound.image.source = icon();
    });
    sound.width = "54px";
    sound.height = "50px";
    put(sound, "top", 93, 192);
    panel.addControl(sound);
  }
}

/** A little too far, and back. */
const bounce = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
