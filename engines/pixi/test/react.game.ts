import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** @pixi/react: React's own code makes the things, so none has a line and their values are text. */
export const game: GameTest = {
  from: "engines/pixi/test/react",
  main: "src/main.tsx",
  clock: clock("app.ticker"),
  still: "yard",
  end: "game.end()",
  click: { yard: ["Score", "Hero", "Ground"] },
  inputs: { scenario: "yard", inputs: { score: 42 }, read: "game.score" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: { views: {}, playing: { scenario: "yard", thing: "Hero", x: 200 } },
  code: "src/Yard.tsx",
  pictures: {
    play: { at: "play/game?scenario=yard&device=iphone-se&land=1", session: "game", pause: true },
  },
};
