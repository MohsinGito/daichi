import type { GameTest } from "../../../tests/engines/game.ts";

/** Its scene is in `index.html`, in the engine's own web components; code adds a few things to it. */
export const game: GameTest = {
  from: "engines/playcanvas/test/elements",
  clock: "game.hero.ms",
  still: "bubbles",
  // The page is the game: it ends with its `<pc-app>`, and another begins with a new one.
  end: `(() => {
    const app = document.querySelector("pc-app");
    const again = app.cloneNode(true);
    for (const canvas of again.querySelectorAll("canvas")) canvas.remove();
    app.replaceWith(again);
  })()`,
  click: { bubbles: ["ground", "wall", "roof", "hero", "bubble"] },
  inputs: { scenario: "bubbles", inputs: { popped: 1 }, read: "game.hero.popped" },
  press: ["ArrowRight", "ArrowRight", 39],
  edit: {
    views: {},
    playing: { scenario: "bubbles", thing: "bubble", x: 3 },
    codeMade: { scenario: "bubbles", file: "src/main.ts", things: ["wall", "bubble"], x: 1 },
  },
  code: "src/main.ts",
  pictures: {
    play: {
      at: "play/game?scenario=bubbles&device=iphone-se&land=1",
      session: "game",
      pause: true,
    },
    scene: {
      at: "play/scene/scenario:bubbles?device=iphone-se&land=1",
      session: "scene",
      click: "wall",
    },
  },
};
