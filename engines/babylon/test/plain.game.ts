import type { GameTest } from "../../../tests/engines/game.ts";

/** Toys on a shelf, one for each way Babylon.js code makes things, and a second scene over it. */
export const game: GameTest = {
  from: "engines/babylon/test/plain",
  clock: "game.shelf.ms",
  still: "shelf",
  end: "game.engine.dispose()",
  click: {
    shelf: ["Crate", "Twin", "Ball", "Toy", "Kite", "Bubble", "Price", "Score", "More", "Needle"],
  },
  inputs: { scenario: "shelf", inputs: { score: 42 }, read: "game.shelf.score" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "shelf", thing: "Hero", x: 1 },
    codeMade: {
      scenario: "shelf",
      file: "src/shelf.ts",
      things: ["Crate", "Twin", "Ball", "Pillar", "Head", "Kite", "Bubble", "Hero", "Score"],
      x: 1,
    },
  },
  code: "src/shelf.ts",
  pictures: {
    play: { at: "play/game?scenario=shelf&device=iphone-se&land=1", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:shelf?device=iphone-se&land=1",
      session: "scene",
      click: "Crate",
    },
  },
};
