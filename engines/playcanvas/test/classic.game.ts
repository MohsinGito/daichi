import type { GameTest } from "../../../tests/engines/game.ts";

/**
 * The older way, as PlayCanvas's online editor builds a game: the engine and the game are script
 * tags, `pc` is global, and nothing bundles them.
 */
export const game: GameTest = {
  from: "engines/playcanvas/test/classic",
  main: "src/game.js",
  clock: "game.runner.script.runner.ms",
  still: "lane",
  end: "game.app.destroy()",
  click: { lane: ["Lane", "Coin", "Runner"] },
  inputs: { scenario: "lane", inputs: { found: 1 }, read: "game.runner.script.runner.found" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "lane", thing: "Runner", x: -3 },
    codeMade: { scenario: "lane", file: "src/game.js", things: ["Lane", "Coin", "Runner"], x: 1 },
  },
  code: "src/game.js",
  pictures: {
    play: { at: "play/game?scenario=lane&device=iphone-se&land=1", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:lane?device=iphone-se&land=1",
      session: "scene",
      click: "Runner",
    },
  },
};
