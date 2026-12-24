import { math, Script } from "playcanvas";
import { settings } from "../settings";

/** Looks at the top of the tower, near enough on a wide screen and on a tall one. */
export class CameraRig extends Script {
  static scriptName = "camera-rig";

  /** How high the tower is, in m. */
  over = 0;
  private at = 0;
  private shake = 0;
  private time = 0;

  /** Goes there at once. */
  jump(over: number) {
    this.over = over;
    this.at = over;
    this.shake = 0;
    this.place();
  }

  /** A bump: `hard` is 1 for a usual one. */
  bump(hard = 1) {
    this.shake = hard;
  }

  postUpdate(dt: number) {
    this.time += dt;
    this.at = math.lerp(this.at, this.over, Math.min(1, dt * settings.round.camera.follow));
    this.shake = Math.max(0, this.shake - dt * 3.5);
    this.place();
  }

  private place() {
    const { camera } = this.entity;
    if (!camera) return;
    const tall = 2 * Math.tan((camera.fov * math.DEG_TO_RAD) / 2);
    const { width, height } = this.app.graphicsDevice;
    // 12.5 m of height, or 7.6 m of width when that is what is short.
    const far = Math.max(12.5, (7.6 * height) / width) / tall;
    const [x, y] = [Math.sin(this.time * 71), Math.cos(this.time * 57)];
    const by = this.shake * settings.round.camera.shake;
    this.entity.setPosition(x * by, this.at + 3.1 + far * 0.07 + y * by, far);
    this.entity.setEulerAngles(-4, 0, 0);
  }
}
