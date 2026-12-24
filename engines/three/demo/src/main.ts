import { WebGLRenderer } from "three";
import { content } from "./content-loader";
import { sound } from "./content-loader/sound";
import { Game } from "./game";
import { Input } from "./input";
import { World } from "./world";

const page = document.getElementById("game") as HTMLElement;
const renderer = new WebGLRenderer({ antialias: true });
page.append(renderer.domElement);

const world = new World();
content.attach({
  renderer,
  scene: world.scene,
  camera: world.camera,
  sound: (id) => sound.play(id),
});

const input: Input = new Input(renderer.domElement, {
  boost: () => game.boost(),
  confirm: () => game.confirm(),
  leave: () => game.title(),
});
const game = new Game(world, input);

function fit(): void {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  world.camera.aspect = window.innerWidth / window.innerHeight;
  world.camera.updateProjectionMatrix();
}
fit();
window.addEventListener("resize", fit);

let last: number | undefined;
renderer.setAnimationLoop((now) => {
  const dt = (now - (last ?? now)) / 1000;
  last = now;
  // The loader's clock: it stops for a moment when an effect freezes the game (hit-stop).
  game.frame(content.update(dt));
  renderer.render(world.scene, world.camera);
});

// Only while developing: Daichi's Scenarios and Actions get the game from here.
if (import.meta.env.DEV) Object.assign(window, { game, __daichiState: () => game.state() });
