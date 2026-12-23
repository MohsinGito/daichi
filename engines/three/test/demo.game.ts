import type { GameTest } from "../../../tests/engines/game.ts";

/** Glimmer Lagoon: everything a Three.js game can use of Daichi. */
export const game: GameTest = {
  from: "engines/three/demo",
  // How far the game's own loop has moved it.
  clock: `(() => {
    if (game.__ms === undefined) {
      const frame = game.frame.bind(game);
      game.__ms = 0;
      game.frame = (seconds) => {
        game.__ms += seconds * 1000;
        frame(seconds);
      };
    }
    return game.__ms;
  })()`,
  still: "fresh-round",
  click: { "fresh-round": ["Skiff", "Crystal", "Count"] },
  inputs: {
    scenario: "last-seconds",
    inputs: { left: 5, aboard: 9, hits: 1 },
    read: `(({ left, aboard, hits }) => ({ left, aboard, hits }))(game.state())`,
  },
  press: ["ArrowRight", "ArrowRight", 39],
  knob: { config: "round", path: "seconds", value: 60, read: "Math.round(game.left)" },
  moment: "crash",
  edit: {
    views: {
      "actor:skiff": { thing: "Flame", along: 1.6 },
      "actor:island": {},
      "ui:hud": { thing: "Crystals" },
      "ui:result": { thing: "Panel" },
    },
    state: { layout: "result", state: "lost" },
  },
  code: "src/game.ts",
  pictures: {
    play: {
      at: "play/game?scenario=fresh-round&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    "scene-actor": {
      at: "play/scene/actor:skiff?device=iphone-se&land=1",
      session: "scene",
      click: "Flame",
    },
    "scene-screen": { at: "play/scene/ui:hud?device=iphone-se&land=1", session: "scene" },
    "scene-scenario": {
      at: "play/scene/scenario:moments.pickup?device=iphone-se&land=1",
      session: "scene",
    },
  },
};
