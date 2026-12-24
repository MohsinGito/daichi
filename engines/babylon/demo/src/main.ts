import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { Game } from "./game";
import { Input } from "./input";
import { settings } from "./settings";
import { Sounds } from "./sounds";

const canvas = document.getElementById("view") as HTMLCanvasElement;
const engine = new Engine(canvas, true, { limitDeviceRatio: 2, adaptToDeviceRatio: true });
/** The longest (s) one picture may take in the game's time: a page that was away doesn't leap. */
const LONGEST = 0.05;
Scene.MaxDeltaTime = LONGEST * 1000;

const sounds = new Sounds();
const [havok] = await Promise.all([
  HavokPhysics(),
  // The words on the screens are drawn once: their font must be there first.
  document.fonts.load("600 20px Fredoka").catch(() => []),
  sounds.load().catch((error) => console.warn("The game plays without sound:", error)),
]);
const game = new Game(engine, havok, new Input(canvas), sounds);

engine.runRenderLoop(() => {
  game.update(Math.min(engine.getDeltaTime() / 1000, LONGEST));
  game.course.scene.render();
});
window.addEventListener("resize", () => {
  engine.resize();
  game.resize();
});

// Only while developing: Daichi's Scenarios and Actions get the game from here.
if (import.meta.env.DEV)
  Object.assign(window, { game, settings, __daichiState: () => game.state() });
