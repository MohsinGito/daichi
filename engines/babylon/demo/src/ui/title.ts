import type { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import { Button } from "@babylonjs/gui/2D/controls/button";
import { Container } from "@babylonjs/gui/2D/controls/container";
import { StackPanel } from "@babylonjs/gui/2D/controls/stackPanel";
import { TextBlock } from "@babylonjs/gui/2D/controls/textBlock";
import type { Best, Game } from "../game";
import { plans } from "../plans";
import { Stars } from "./stars";
import { button, CORAL, clock, put, type Screen, upright, words } from "./style";

const COLORS = [CORAL, "#8a5bd6", "#1f9c90"];

/** The name of the game over the first course, and a card for each course. */
export class Title implements Screen {
  readonly root = new Container("Title");

  constructor(ui: AdvancedDynamicTexture, game: Game) {
    ui.addControl(this.root);
    const tall = upright(ui);

    const name = new TextBlock("Name", "Gem Roller");
    words(name, 68);
    name.height = "90px";
    put(name, "top", 0, 52);
    this.root.addControl(name);
    const says = new TextBlock("Says", "Roll over the islands, take the gems, reach the gate.");
    words(says, 19);
    says.height = "60px";
    says.width = "390px";
    says.textWrapping = true;
    put(says, "top", 0, 134);
    this.root.addControl(says);

    const cards = new StackPanel("Courses");
    cards.isVertical = tall;
    if (tall) cards.width = "300px";
    else cards.height = "150px";
    put(cards, "bottom", 0, -44);
    this.root.addControl(cards);
    for (const [i, plan] of plans.entries())
      cards.addControl(
        this.card(plan.name, game.best(plan.id), COLORS[i], () => game.play(plan.id)),
      );
  }

  private card(name: string, best: Best | undefined, color: string | undefined, go: () => void) {
    // Around the card, so there is room between two of them.
    const room = new Container(name);
    room.width = "210px";
    room.height = "146px";
    const card = new Button(name);
    button(card, color, go);
    card.width = "194px";
    card.height = "130px";
    room.addControl(card);
    const label = new TextBlock("Course", name);
    words(label, 23, "#fff6ea");
    label.height = "32px";
    put(label, "top", 0, 14);
    card.addControl(label);
    const { root } = new Stars(34, best?.stars);
    put(root, "top", 0, 50);
    card.addControl(root);
    const time = new TextBlock("Best", best ? `Best ${clock(best.seconds)}` : "Not rolled yet");
    words(time, 15, "#fff6ea");
    time.height = "20px";
    put(time, "bottom", 0, -14);
    card.addControl(time);
    return room;
  }
}
