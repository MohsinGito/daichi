import type { GameTest } from "../../../tests/engines/game.ts";

/** Toys in a yard, one for each way PlayCanvas code makes things, as its official template starts. */
export const game: GameTest = {
  from: "engines/playcanvas/test/plain",
  clock: "game.yard.ms",
  still: "yard",
  end: "game.app.destroy()",
  click: {
    yard: ["Crate", "Twin", "Ball", "Pillar", "Head", "Kite", "Smoke", "Price", "Score", "More"],
  },
  inputs: { scenario: "yard", inputs: { score: 42 }, read: "game.yard.score" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "yard", thing: "Hero", x: 1 },
    codeMade: {
      scenario: "yard",
      file: "src/yard.ts",
      things: ["Crate", "Twin", "Ball", "Pillar", "Head", "Price", "Hero", "Score"],
      x: 1,
    },
  },
  code: "src/yard.ts",
  pictures: {
    play: { at: "play/game?scenario=yard&device=iphone-se&land=1", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:yard?device=iphone-se&land=1",
      session: "scene",
      click: "Crate",
    },
  },
};
