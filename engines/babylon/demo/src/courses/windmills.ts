import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Plan } from "../course";

/** Stepping stones, arms that sweep the grass, and a pad up to a long slope. */
export const windmills: Plan = {
  id: "windmills",
  name: "Windmill Row",
  par: 24,
  build(course) {
    const { scene, looks } = course;

    const start = CreateCylinder("Start", { height: 1, diameter: 7, tessellation: 26 }, scene);
    start.position = new Vector3(0, -0.5, 0);
    const one = CreateCylinder("Stone 1", { height: 0.8, diameter: 3, tessellation: 16 }, scene);
    one.position = new Vector3(1.4, -0.2, 6.2);
    const two = CreateCylinder("Stone 2", { height: 0.8, diameter: 3, tessellation: 16 }, scene);
    two.position = new Vector3(-1.4, 0, 10.2);
    const three = CreateCylinder("Stone 3", { height: 0.8, diameter: 3, tessellation: 16 }, scene);
    three.position = new Vector3(1.2, 0.2, 14.2);
    const green = CreateCylinder(
      "Mill green",
      { height: 1, diameter: 10, tessellation: 32 },
      scene,
    );
    green.position = new Vector3(0, 0.1, 22);
    const rest = CreateCylinder("Rest", { height: 1, diameter: 6, tessellation: 24 }, scene);
    rest.position = new Vector3(0, 0.1, 31);
    const high = CreateCylinder(
      "High place",
      { height: 1, diameter: 6.5, tessellation: 24 },
      scene,
    );
    high.position = new Vector3(0, 4, 39.5);
    const twin = CreateCylinder("Twin green", { height: 1, diameter: 10, tessellation: 32 }, scene);
    twin.position = new Vector3(20, 0.1, 39.5);
    const last = CreateCylinder(
      "Last island",
      { height: 1, diameter: 6.5, tessellation: 24 },
      scene,
    );
    last.position = new Vector3(20, 0.1, 49.5);
    course.island(start, one, two, three, green, rest, high, twin, last);

    const slope = CreateBox("Slope", { width: 13.4, height: 0.4, depth: 3 }, scene);
    slope.position = new Vector3(9.3, 2.38, 39.5);
    slope.rotation.z = -0.3;
    course.plank(slope);

    const arm = CreateBox("Arm", { width: 8.6, height: 0.6, depth: 0.5 }, scene);
    arm.position = new Vector3(0, 0.95, 22);
    course.mill(arm, 0.16);
    const cross = CreateBox("Cross 1", { width: 8.6, height: 0.6, depth: 0.5 }, scene);
    cross.position = new Vector3(20, 0.95, 39.5);
    course.mill(cross, -0.13);
    const other = CreateBox("Cross 2", { width: 8.6, height: 0.6, depth: 0.5 }, scene);
    other.position = new Vector3(20, 0.95, 39.5);
    other.rotation.y = Math.PI / 2;
    course.mill(other, -0.13);

    const pad = CreateCylinder("Pad", { height: 0.16, diameter: 1.8, tessellation: 28 }, scene);
    pad.position = new Vector3(0, 0.68, 32.4);
    course.pad(pad, 15.5);

    const flag = CreateCylinder("Flag", { height: 2.2, diameter: 0.12, tessellation: 10 }, scene);
    flag.position = new Vector3(1.9, 1.7, 30);
    course.flag(flag);

    const gate = CreateTorus("Gate", { diameter: 3, thickness: 0.34, tessellation: 44 }, scene);
    gate.position = new Vector3(20, 1.8, 50.6);
    gate.rotation = new Vector3(Math.PI / 2, 0, 0);
    course.finish(gate);

    course.scatter([
      [1.4, 0.2, 6.2],
      [-1.4, 0.4, 10.2],
      [1.2, 0.6, 14.2],
      [-3.2, 0.6, 22],
      [3.2, 0.6, 22],
      [0, 0.6, 25.4],
      [0, 5.2, 36.6],
      [0, 4.5, 39.5],
      [7, 3.3, 39.5],
      [11.5, 1.9, 39.5],
      [23.2, 0.6, 39.5],
    ]);
    looks.plant(-2.2, 0, -1.4, 1.1);
    looks.plant(2.3, 0, 1, 0.9);
    looks.plant(-2, 0.6, 31.6);
    looks.plant(-2.2, 4.5, 40.4, 1.1);
    looks.plant(17.7, 0.6, 50.6, 1.1);
    looks.plant(22.2, 0.6, 48.2, 0.9);
  },
};
