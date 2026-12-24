import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GameTest } from "../../../tests/engines/game.ts";

const RIG = join(import.meta.dirname, "../../phaser/demo/src/characters/boarlet.rig.json");

/** Glimmer Lagoon: everything a Three.js game can use of Daichi. */
export const game: GameTest = {
  from: "engines/three/demo",
  /** The lagoon has nobody in it, so the other demo lends a rigged 2D character. */
  prepare(dir) {
    copyFileSync(RIG, join(dir, "src/content/boarlet.rig.json"));
    const boar = { name: "Boar", type: "mesh", character: "boarlet" };
    writeFileSync(
      join(dir, "src/content/actors/boar.actor.json"),
      JSON.stringify({ root: { name: "Root", type: "group", children: [boar] } }, null, 2),
    );
  },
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
  end: `document.querySelector("canvas").remove()`,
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
      "actor:boar": {},
      "ui:hud": { thing: "Crystals" },
      "ui:result": { thing: "Panel" },
    },
    playing: { scenario: "fresh-round", thing: "Skiff", x: 1 },
    state: { layout: "result", state: "lost" },
  },
  parts: {
    add: ["economy", "catalog", "retention", "characters"],
    uses: {
      "a character placed in an actor": `(async () => {
        const { content } = await import("/src/content-loader/index.ts");
        const { characters } = await import("/src/content-loader/characters.ts");
        await characters.load(["boarlet"]);
        const boar = characters.of(content.actor("boar"));
        return { is: boar.character, "runs": boar.play("run") };
      })()`,
    },
  },
  code: "src/game.ts",
  pictures: {
    "scene-character": { at: "play/scene/actor:boar?device=iphone-se&land=1", session: "scene" },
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
