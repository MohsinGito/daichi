import { Script } from "playcanvas";

export class Spin extends Script {
  static scriptName = "spin";

  /** Degrees a second. */
  speed = 30;

  update(dt: number) {
    this.entity.rotate(0, this.speed * dt, 0);
  }
}
