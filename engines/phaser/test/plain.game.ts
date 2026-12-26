import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** A small game drawn by its own code alone: no content files, no loader. */
export const game: GameTest = {
  from: "engines/phaser/test/plain",
  clock: clock("yard"),
  still: "yard",
  end: "game.destroy(true)",
  click: { yard: ["Score", "Hero", "Ball"] },
  inputs: { scenario: "yard", inputs: { score: 42 }, read: `game.scene.getScene("yard").score` },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "yard", thing: "Kite", x: 200 },
    codeMade: {
      scenario: "yard",
      file: "src/yard.ts",
      things: ["Score", "Sun", "Ball", "Kite", "Star", "Hero"],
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
