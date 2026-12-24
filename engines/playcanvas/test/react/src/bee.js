import { Script } from "playcanvas";

export class Bee extends Script {
  static scriptName = "bee";

  speed = 1;
  ms = 0;
  keys = new Set();

  initialize() {
    addEventListener("keydown", (e) => this.keys.add(e.code));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    globalThis.game = { ...globalThis.game, bee: this };
  }

  update(dt) {
    this.ms += dt * 1000;
    if (this.keys.has("ArrowRight")) this.entity.translate(this.speed * dt, 0, 0);
  }
}
