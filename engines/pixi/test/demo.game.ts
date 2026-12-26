import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** Grumble Home: a whole PixiJS game, its things all made by code. */
export const game: GameTest = {
  from: "engines/pixi/demo",
  clock: clock("app.ticker"),
  still: "first-steps",
  end: `app.destroy({ removeView: true }, { children: true })`,
  click: { "first-steps": ["Pangolin", "glowcap", "caps", "ground"] },
  inputs: {
    scenario: "on-the-way",
    inputs: { way: 25, hearts: 3, caps: 7 },
    read: `(({ hearts, caps, way }) => ({ hearts, caps, way: Math.round(way * 100) }))(game.state())`,
  },
  press: ["ArrowUp", "ArrowUp", 38],
  knob: { config: "pangolin", path: "run.speed", value: 600, read: "Math.round(game.run.speed)" },
  edit: {
    views: {},
    playing: { scenario: "result", thing: "Home at last", x: 40 },
    codeMade: {
      scenario: "title",
      file: "src/view/Screens.ts",
      things: ["Grumble", "It is late"],
      x: 120,
    },
  },
  code: "src/run.ts",
  pictures: {
    play: {
      at: "play/game?scenario=on-the-way&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "scene-scenario": {
      at: "play/scene/scenario:up-close.bump?device=iphone-se&land=1",
      session: "scene",
      click: "Pangolin",
    },
  },
};
