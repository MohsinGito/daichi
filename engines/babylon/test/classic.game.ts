import type { GameTest } from "../../../tests/engines/game.ts";

/**
 * Code from Babylon's Playground on a page of its own: script tags, `BABYLON` global, a scene that is
 * made in a promise, and nothing that bundles them.
 */
export const game: GameTest = {
  from: "engines/babylon/test/classic",
  main: "src/start.js",
  clock: "pond.ms",
  still: "pond",
  end: "engine.dispose()",
  click: { pond: ["water", "duck", "stone", "count"] },
  inputs: { scenario: "pond", inputs: { laps: 7 }, read: "pond.laps" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "pond", thing: "duck", x: 2 },
    codeMade: {
      scenario: "pond",
      file: "src/scene.js",
      things: ["duck", "leaf", "stone", "count"],
      x: 1,
    },
  },
  code: "src/scene.js",
  pictures: {
    play: { at: "play/game?scenario=pond&device=iphone-se&land=1", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:pond?device=iphone-se&land=1",
      session: "scene",
      click: "duck",
    },
  },
};
