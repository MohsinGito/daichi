import { Entity, Script } from "playcanvas";
import { paint } from "../looks";

/** A gull that flies its round over the harbour. */
export class Gull extends Script {
  static scriptName = "gull";

  /** How wide its round is, in m. */
  far = 8;
  high = 8;
  /** How long a round takes. */
  seconds = 12;
  /** Where in its round it starts, from 0 to 1. */
  start = 0;
  private time = 0;
  private readonly wings: Entity[] = [];

  initialize() {
    const white = paint("#fffaf0", 0.2);
    const body = new Entity("Gull body");
    body.addComponent("render", { type: "capsule", material: white });
    body.setLocalEulerAngles(90, 0, 0);
    body.setLocalScale(0.22, 0.34, 0.22);
    this.entity.addChild(body);
    for (const side of [-1, 1]) {
      const shoulder = new Entity("Gull wing");
      this.entity.addChild(shoulder);
      const wing = new Entity("Feathers");
      wing.addComponent("render", { type: "box", material: white });
      wing.setLocalPosition(side * 0.42, 0, 0);
      wing.setLocalScale(0.8, 0.04, 0.26);
      shoulder.addChild(wing);
      this.wings.push(shoulder);
    }
  }

  update(dt: number) {
    this.time += dt;
    const at = (this.time / this.seconds + this.start) * 2 * Math.PI;
    this.entity.setLocalPosition(
      Math.cos(at) * this.far,
      this.high + Math.sin(at * 3) * 0.5,
      -9 + Math.sin(at) * this.far * 0.6,
    );
    this.entity.setLocalEulerAngles(0, -(at * 180) / Math.PI, 0);
    const flap = Math.sin(this.time * 9) * 28 * Math.max(0.15, Math.sin(this.time * 0.8));
    this.wings.forEach((wing, i) => {
      wing.setLocalEulerAngles(0, 0, i === 0 ? -flap : flap);
    });
  }
}
