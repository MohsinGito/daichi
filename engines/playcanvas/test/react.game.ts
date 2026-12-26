import type { GameTest } from "../../../tests/engines/game.ts";

/** Its scene is React components, twice at the start, as React does while one develops. */
export const game: GameTest = {
  from: "engines/playcanvas/test/react",
  main: "src/main.jsx",
  clock: "game.bee.ms",
  still: "garden",
  end: "game.end()",
  click: { garden: ["stem", "petals", "bee"] },
  inputs: { scenario: "garden", inputs: { flowers: 2 }, read: "game.flowers" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: { views: {}, playing: { scenario: "garden", thing: "bee", x: 3 } },
  code: "src/Garden.jsx",
  pictures: {
    play: { at: "play/game?scenario=garden&device=iphone-se&land=1", session: "game", pause: true },
    scene: {
      at: "play/scene/scenario:garden?device=iphone-se&land=1",
      session: "scene",
      click: "petals",
    },
  },
};
