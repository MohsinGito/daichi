import type { GameTest } from "../../../tests/engines/game.ts";
import { clock, probe } from "./probe.ts";

/** Dodge the Creeps: a small finished game, made the way Godot's own docs teach. */
export const game: GameTest = {
  from: "engines/godot/demo",
  prepare: probe,
  clock,
  still: "title",
  click: { "first-seconds": ["Score", "Player"], title: ["Start"] },
  inputs: { scenario: "swarm", inputs: { score: 7, creeps: 0 }, read: `godot("main.score")` },
  press: ["ArrowRight", "ArrowRight", 39],
  knob: {
    config: "dodge",
    path: "player.speed",
    value: 640,
    read: `godot("root.get_node('Numbers').player.speed")`,
  },
  edit: {
    views: {
      "scene:game.creep": { thing: "Sprite" },
      "scene:ui.hud": { thing: "PauseButton" },
      "scene:ui.title": {},
    },
    playing: { scenario: "first-seconds", thing: "PauseButton", x: 40 },
  },
  code: "game/main.gd",
  remark: "# changed",
  out: "build/web",
  pictures: {
    play: {
      at: "play/game?scenario=swarm&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "scene-own-file": {
      at: "play/scene/scene:ui.title?device=iphone-se&land=1",
      session: "scene",
      click: "Start",
    },
    "scene-scenario": {
      at: "play/scene/scenario:swarm?device=iphone-se&land=1",
      session: "scene",
      click: "Player",
    },
  },
};
