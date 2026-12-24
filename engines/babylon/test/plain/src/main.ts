import { Engine } from "@babylonjs/core";
import { Compass } from "./compass";
import { Shelf } from "./shelf";

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const engine = new Engine(canvas, true);
const shelf = new Shelf(engine);
const compass = new Compass(engine);

engine.runRenderLoop(() => {
  shelf.update(engine.getDeltaTime());
  shelf.scene.render();
  compass.scene.render();
});
addEventListener("resize", () => engine.resize());

(globalThis as unknown as { game: object }).game = { engine, shelf, compass };
