import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** Prairie Panic: content files, a rigged hero, feel, tuning, screens and nine Scenarios. */
export const game: GameTest = {
  from: "demo/prairie-panic",
  clock: clock("arena"),
  still: "shop-1000",
  click: { "shop-1000": ["Title", "ForkIcon"], "first-wave": ["Hero", "Ground2", "WaveLabel"] },
  inputs: {
    scenario: "first-wave",
    inputs: { coins: 77 },
    read: `game.scene.getScene("arena").run.coins`,
  },
  press: ["ArrowRight", "ArrowRight", 39],
  knob: {
    config: "hero",
    path: "run.speed",
    value: 500,
    read: `import("/src/content-loader/index.ts").then((m) => m.content.config("hero").run.speed)`,
  },
  moment: "coin-pickup",
  edit: {
    views: {
      "scene:arena": { thing: "Dirt" },
      "actor:boarlet": {},
      "actor:mothqueen": {},
      "ui:hud": { thing: "WaveLabel", along: 0.2 },
      "ui:shop": { thing: "Title" },
    },
    drop: { view: "scene:arena", actor: "coin" },
    state: { layout: "shop", state: "rich" },
  },
  code: "src/game/arena.ts",
  pictures: {
    play: {
      at: "play/game?scenario=first-wave&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "scene-arena": {
      at: "play/scene/scene:arena?device=iphone-se&land=1",
      session: "scene",
      click: "Dirt",
    },
    "scene-actor": { at: "play/scene/actor:boarlet?device=iphone-se&land=1", session: "scene" },
    "scene-screen": { at: "play/scene/ui:shop?device=iphone-se&land=1", session: "scene" },
    "scene-scenario": {
      at: "play/scene/scenario:shop-1000?device=iphone-se&land=1",
      session: "scene",
    },
  },
};
