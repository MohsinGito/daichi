import type { GameTest } from "../game.ts";

/**
 * Yard: a game whose engine Daichi doesn't have. Its pack is in the game, there is no `package.json`,
 * and the engine runs in a worker, by its own clock and out of the page's reach.
 */
export const game: GameTest = {
  from: "tests/engines/own/yard",
  main: "src/main.js",
  clock: `paper.ask("time")`,
  ownTime: true,
  still: "coin",
  end: "paper.end()",
  click: { coin: ["Hero", "Coin", "Fence"] },
  inputs: {
    scenario: "coin",
    inputs: { score: 9 },
    read: `paper.ask("state").then((s) => s.score)`,
  },
  press: ["ArrowRight", "ArrowRight", 39],
  knob: {
    config: "yard",
    path: "hero.speed",
    value: 320,
    read: `paper.ask("numbers").then((n) => n.hero.speed)`,
  },
  edit: { views: {}, playing: { scenario: "coin", thing: "Hero", x: 100 } },
  code: "src/yard.js",
  pictures: {
    play: { at: "play/game?scenario=coin&device=iphone-se&land=1", session: "game", pause: true },
    "scene-scenario": {
      at: "play/scene/scenario:coin?device=iphone-se&land=1",
      session: "scene",
      click: "Hero",
    },
  },
};
