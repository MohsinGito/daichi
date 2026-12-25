import Phaser from "phaser";
import { Yard } from "./yard";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: "#203040",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 640, height: 360 },
  scene: [Yard],
});

(globalThis as unknown as { game: Phaser.Game }).game = game;
