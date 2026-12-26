import type { GameTest } from "../../../tests/engines/game.ts";

/** Gem Roller: everything a Babylon.js game can use of Daichi. */
export const game: GameTest = {
  from: "engines/babylon/demo",
  // How far the game's own loop has moved it.
  clock: `(() => {
    if (game.__ms === undefined) {
      const update = game.update.bind(game);
      game.__ms = 0;
      game.update = (seconds) => {
        game.__ms += seconds * 1000;
        update(seconds);
      };
    }
    return game.__ms;
  })()`,
  still: "garden",
  end: "game.course.scene.getEngine().dispose()",
  click: { garden: ["Marble", "Start", "Step", "Gem", "Time"] },
  inputs: {
    scenario: "garden",
    inputs: { seconds: 12, gems: 4 },
    read: "(({ seconds, gems }) => ({ seconds, gems }))(game.state())",
  },
  press: ["ArrowUp", "ArrowUp", 38],
  knob: {
    config: "settings",
    path: "camera.radius",
    value: 20,
    read: "settings.camera.radius",
  },
  edit: {
    views: {},
    playing: { scenario: "garden", thing: "Start", x: 1 },
    codeMade: {
      scenario: "garden",
      file: "src/courses/garden.ts",
      things: ["Start", "Step", "Ledge"],
      x: 1,
    },
  },
  code: "src/course.ts",
  pictures: {
    play: { at: "play/game?scenario=garden&device=iphone-se&land=1", session: "game", pause: true },
    "scene-scenario": {
      at: "play/scene/scenario:garden?device=iphone-se&land=1",
      session: "scene",
      click: "Step",
    },
  },
};
