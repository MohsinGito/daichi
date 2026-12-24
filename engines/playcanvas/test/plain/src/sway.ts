import { type AppBase, createScript, type ScriptType } from "playcanvas";

interface Sway extends ScriptType {
  height: number;
  time: number;
}

/** A script the older way, as many games still have them. */
export function addSway(app: AppBase) {
  const Sway = createScript("sway", app) as unknown as typeof ScriptType;
  Sway.attributes.add("height", { type: "number", default: 0.1, title: "Height" });
  Sway.prototype.initialize = function (this: Sway) {
    this.time = 0;
  };
  Sway.prototype.update = function (this: Sway, dt: number) {
    this.time += dt;
    const { x, z } = this.entity.getLocalPosition();
    this.entity.setLocalPosition(x, 2.4 + Math.sin(this.time * 2) * this.height, z);
  };
}
