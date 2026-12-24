import type { GameTest } from "../../../tests/engines/game.ts";
import { clock } from "./clock.ts";

/** Prairie Panic: content files, a rigged hero, feel, tuning, screens and nine Scenarios. */
export const game: GameTest = {
  from: "engines/phaser/demo",
  clock: clock("arena"),
  still: "shop-1000",
  end: "game.destroy(true)",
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
      "scene:arena": { thing: "Ground2", also: "Hero" },
      "actor:boarlet": {},
      "actor:mothqueen": {},
      "ui:hud": { thing: "WaveLabel", along: 0.2 },
      "ui:shop": { thing: "Title" },
    },
    playing: { scenario: "first-wave", thing: "Hero", x: 700 },
    drop: { view: "scene:arena", actor: "coin" },
    state: { layout: "shop", state: "rich" },
  },
  code: "src/game/arena.ts",
  image: {
    file: "public/assets/props/heart.png",
    by: "public/assets/ui/button.png",
    read: `game.textures.get("assets/props/heart.png").getSourceImage().width`,
  },
  pictures: {
    play: {
      at: "play/game?scenario=first-wave&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "scene-arena": {
      at: "play/scene/scene:arena?device=iphone-se&land=1",
      session: "scene",
      click: "Hero",
    },
    "scene-actor": { at: "play/scene/actor:boarlet?device=iphone-se&land=1", session: "scene" },
    "scene-screen": { at: "play/scene/ui:shop?device=iphone-se&land=1", session: "scene" },
    "scene-scenario": {
      at: "play/scene/scenario:shop-1000?device=iphone-se&land=1",
      session: "scene",
    },
  },
};
