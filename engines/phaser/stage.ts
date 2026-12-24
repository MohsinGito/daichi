/** Daichi's own stage for a scene, actor or screen of a Phaser game, without the game. */
import type { DrawStage } from "@daichi/kit/stage";
import Phaser from "phaser";
import { DaichiGame, GLOBAL_KEY } from "./link/plugin";
import { GameCharacters } from "./loader/gameCharacters";

export const draw: DrawStage = ({ content, rigs, parent, width, height, pixelRatio }) => {
  new GameCharacters(rigs);
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent,
    backgroundColor: "#1b1d24",
    render: { mipmapFilter: "LINEAR_MIPMAP_LINEAR" },
    scale: { mode: Phaser.Scale.NONE, width, height, zoom: 1 / pixelRatio },
    plugins: {
      global: [{ key: GLOBAL_KEY, plugin: DaichiGame, start: true, data: { content } }],
    },
    scene: [],
    banner: false,
    audio: { noAudio: true },
  });
  return (w, h) => {
    if (w !== game.scale.width || h !== game.scale.height) game.scale.resize(w, h);
  };
};
