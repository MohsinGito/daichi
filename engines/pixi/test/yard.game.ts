import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** A small game with the packs people use beside PixiJS: @pixi/ui, @pixi/sound and GSAP. */
export const game: GameTest = {
  from: "engines/pixi/test/yard",
  clock: clock("app.ticker"),
  still: "yard",
  end: "app.destroy({ removeView: true }, { children: true })",
  click: { yard: ["Score", "Hero", "Ball", "Button", "Wall"] },
  inputs: { scenario: "yard", inputs: { score: 42 }, read: "game.score" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "yard", thing: "Kite", x: 200 },
    codeMade: {
      scenario: "yard",
      file: "src/yard.ts",
      things: ["Score", "Sun", "Ball", "Kite", "Star", "Hero", "Button"],
      x: 200,
    },
  },
  parts: { add: ["economy", "catalog", "sound", "retention"] },
  code: "src/yard.ts",
  pictures: {
    play: { at: "play/game?scenario=yard&device=iphone-se&land=1", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:yard?device=iphone-se&land=1",
      session: "scene",
      click: "Kite",
    },
  },
};
