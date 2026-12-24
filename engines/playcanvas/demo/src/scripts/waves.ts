import { calculateNormals, Mesh, MeshInstance, PRIMITIVE_TRIANGLES, Script } from "playcanvas";
import { paint } from "../looks";

/** How many squares the sea has each way. */
const [ACROSS, DEEP] = [44, 30];

/** The sea: a sheet of flat triangles that heaves. */
export class Waves extends Script {
  static scriptName = "waves";

  /** How big a square is, in m. */
  square = 1.9;
  /** How high the waves are, in m. */
  height = 0.16;
  /** How fast it heaves. */
  speed = 1;
  private time = 0;
  private readonly corners: number[] = [];
  private order: number[] = [];
  private mesh: Mesh | null = null;

  initialize() {
    const at = (x: number, z: number) =>
      this.corners.push((x - ACROSS / 2) * this.square, 0, (z - DEEP * 0.7) * this.square);
    for (let z = 0; z < DEEP; z++) {
      for (let x = 0; x < ACROSS; x++) {
        at(x, z);
        at(x, z + 1);
        at(x + 1, z + 1);
        at(x, z);
        at(x + 1, z + 1);
        at(x + 1, z);
      }
    }
    this.order = [...Array(this.corners.length / 3).keys()];
    this.mesh = new Mesh(this.app.graphicsDevice);
    this.mesh.clear(true, false);
    this.heave();
    this.entity.addComponent("render", {
      meshInstances: [new MeshInstance(this.mesh, paint("#2a7f93", 0.62))],
      castShadows: false,
    });
  }

  update(dt: number) {
    this.time += dt * this.speed;
    this.heave();
  }

  private heave() {
    const { corners, order, time, mesh } = this;
    for (let i = 0; i < corners.length; i += 3) {
      const [x = 0, z = 0] = [corners[i], corners[i + 2]];
      const heave = Math.sin(x * 0.7 + time * 1.3) + Math.sin(z * 0.9 - time * 0.9 + x * 0.35);
      corners[i + 1] = this.height * (heave - 0.4);
    }
    mesh?.setPositions(corners);
    mesh?.setNormals(calculateNormals(corners, order));
    mesh?.update(PRIMITIVE_TRIANGLES);
  }
}
