import { Script } from "playcanvas";

/** Leans to one side and the other, as things that float do. */
export class Turn extends Script {
  static scriptName = "turn";

  /** How far, in degrees. */
  lean = 8;
  /** How long once there and back takes. */
  seconds = 3;
  private time = 0;

  update(dt: number) {
    this.time += dt;
    const at = (this.time * 2 * Math.PI) / this.seconds;
    this.entity.setLocalEulerAngles(
      Math.cos(at * 0.7) * this.lean * 0.5,
      0,
      Math.sin(at) * this.lean,
    );
  }
}
