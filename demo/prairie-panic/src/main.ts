import Phaser from "phaser";
import { ArenaScene } from "./game/arena";
import { BootScene } from "./game/boot";

/**
 * Sharp on every screen: the canvas has one pixel per device pixel (2–3× on phones and retina
 * screens) and is shown at the page size. Cameras and screens scale from the canvas size, so the
 * game looks the same, only crisper.
 */
const dpr = () => Math.min(3, Math.max(1, window.devicePixelRatio || 1));
const size = () => ({ w: Math.round(window.innerWidth * dpr()), h: Math.round(window.innerHeight * dpr()) });

const start = size();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#c98a6b",
  scale: { mode: Phaser.Scale.NONE, width: start.w, height: start.h, zoom: 1 / dpr() },
  // Big pictures shrink smoothly instead of looking grainy.
  render: { antialias: true, mipmapFilter: "LINEAR_MIPMAP_LINEAR" },
  input: { activePointers: 4 },
  scene: [BootScene, ArenaScene],
});

const fit = () => {
  const { w, h } = size();
  game.scale.setZoom(1 / dpr());
  game.scale.resize(w, h);
};
window.addEventListener("resize", fit);
window.visualViewport?.addEventListener("resize", fit);

(globalThis as unknown as { game: Phaser.Game }).game = game;
