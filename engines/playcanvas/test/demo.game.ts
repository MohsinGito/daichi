import type { GameTest } from "../../../tests/engines/game.ts";

/** Tipsy Cargo: a whole game, with Ammo's physics, laid out and tuned as one makes it in Daichi. */
export const game: GameTest = {
  from: "engines/playcanvas/demo",
  clock: "game.ms",
  still: "fresh-ship",
  end: "game.app.destroy()",
  click: { "fresh-ship": ["Hull", "Pier", "Buoy", "Score"], title: ["Start", "Lighthouse"] },
  inputs: {
    scenario: "tall-tower",
    inputs: { loaded: 5, hearts: 1, crooked: 0 },
    read: "(({ loaded, hearts }) => ({ loaded, hearts }))(game.state())",
  },
  press: [" ", "Space", 32],
  knob: {
    config: "crane",
    path: "rope",
    value: 4.5,
    read: "Math.round((game.crane.height - game.crane.over) * 10) / 10",
  },
  edit: {
    views: {},
    playing: { scenario: "fresh-ship", thing: "Pier", x: -7 },
    codeMade: {
      scenario: "fresh-ship",
      file: "src/harbour.ts",
      things: ["Buoy", "Waiting crate", "Tower"],
      x: 1,
    },
  },
  code: "src/game.ts",
  image: {
    file: "public/art/crate.png",
    by: "public/art/heart.png",
    read: `game.app.assets.find("crate").resource.width`,
  },
  pictures: {
    play: {
      at: "play/game?scenario=tall-tower&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "play-title": { at: "play/game?scenario=title&device=iphone-15", session: "game", pause: true },
    "scene-code-made": {
      at: "play/scene/scenario:fresh-ship?device=iphone-se&land=1",
      session: "scene",
      click: "Buoy",
    },
    "scene-words": {
      at: "play/scene/scenario:title?device=iphone-se&land=1",
      session: "scene",
      click: "Start",
    },
  },
};
