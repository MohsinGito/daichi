import {
  type Engine,
  FreeCamera,
  HemisphericLight,
  MeshBuilder,
  Scene,
  Vector3,
} from "@babylonjs/core";

/** A scene of its own over the first one, with its own camera. */
export class Compass {
  readonly scene: Scene;

  constructor(engine: Engine) {
    this.scene = new Scene(engine);
    this.scene.autoClear = false;
    const camera = new FreeCamera("Compass camera", new Vector3(0, 0, -8), this.scene);
    camera.layerMask = 1;
    new HemisphericLight("Compass light", new Vector3(0, 1, -1), this.scene);
    const needle = MeshBuilder.CreateCylinder("Needle", { diameterTop: 0, diameter: 0.5 });
    needle.layerMask = 1;
    needle.position.set(5, 2.4, 0);
    needle.scaling.y = 0.6;
  }
}
