import type { GameTest } from "../../../tests/engines/game.ts";

/** Plain JavaScript with a renderer and a loop of its own: PixiJS without its `Application`. */
export const game: GameTest = {
  from: "engines/pixi/test/loop",
  main: "src/main.js",
  clock: "game.time",
  still: "loop",
  end: "game.over = true; game.renderer.destroy({ removeView: true })",
  click: { loop: ["Lives", "Back", "Front", "Pane", "Hero"] },
  inputs: { scenario: "loop", inputs: { lives: 1 }, read: "game.lives" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "loop", thing: "Front", x: 200 },
    codeMade: { scenario: "loop", file: "src/main.js", things: ["Lives", "Pane"], x: 200 },
  },
  code: "src/main.js",
  pictures: {
    "scene-code-made": {
      at: "play/scene/scenario:loop?device=iphone-se&land=1",
      session: "scene",
      click: "Pane",
    },
  },
};
