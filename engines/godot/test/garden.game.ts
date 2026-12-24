import type { GameTest } from "../../../tests/engines/game.ts";
import { clock, probe } from "./probe.ts";

/**
 * Lamp Garden: 3D, as projects of Godot 4.3 are (no uids). An autoload, a menu made of Controls with a
 * theme, a scene read on a thread of its own, instanced scenes, shaders, and a game that pauses its tree.
 */
export const game: GameTest = {
  from: "engines/godot/test/garden",
  prepare: probe,
  clock,
  still: "lamps",
  click: { lamps: ["Globe", "Body"], menu: ["Play"], held: ["GoOn"] },
  inputs: {
    scenario: "lamps",
    inputs: { lit: 3 },
    read: `godot("root.get_node('Garden').lit")`,
  },
  press: ["ArrowRight", "ArrowRight", 39],
  knob: {
    config: "garden",
    path: "lamp.energy",
    value: 6,
    read: `godot("main.get_node('Lamps/West/Light').light_energy")`,
  },
  edit: {
    views: {
      "scene:levels.first": { thing: "Hero" },
      "scene:things.lamp": {},
      "scene:menu.menu": {},
    },
    playing: { scenario: "lamps", thing: "Hero", x: 2 },
  },
  code: "things/hero.gd",
  remark: "# changed",
  out: "build/web",
  pictures: {
    play: { at: "play/game?scenario=lamps&device=iphone-se&land=1", session: "game", pause: true },
    "scene-own-file": {
      at: "play/scene/scene:levels.first?device=iphone-se&land=1",
      session: "scene",
      click: "Hero",
    },
  },
};
