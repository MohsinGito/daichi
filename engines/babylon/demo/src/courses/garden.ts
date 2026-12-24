import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Plan } from "../course";

/** The first one: a bridge, two hops, a slope and a ferry. */
export const garden: Plan = {
  id: "garden",
  name: "Garden Steps",
  par: 20,
  build(course) {
    const { scene, looks } = course;

    const start = CreateCylinder("Start", { height: 1, diameter: 8, tessellation: 28 }, scene);
    start.position = new Vector3(0, -0.5, 0);
    const second = CreateCylinder(
      "Second island",
      { height: 1, diameter: 7, tessellation: 26 },
      scene,
    );
    second.position = new Vector3(0, -0.5, 13);
    const step = CreateCylinder("Step", { height: 1, diameter: 5, tessellation: 22 }, scene);
    step.position = new Vector3(6.2, 0.4, 15.5);
    const ledge = CreateCylinder("Ledge", { height: 1, diameter: 5, tessellation: 22 }, scene);
    ledge.position = new Vector3(7, 1.2, 22.5);
    const meadow = CreateCylinder("Meadow", { height: 1, diameter: 9, tessellation: 30 }, scene);
    meadow.position = new Vector3(7, -0.5, 36);
    const last = CreateCylinder("Last island", { height: 1, diameter: 8, tessellation: 28 }, scene);
    last.position = new Vector3(-9, -0.5, 37);
    course.island(start, second, step, ledge, meadow, last);

    const bridge = CreateBox("Bridge", { width: 2.6, height: 0.4, depth: 7 }, scene);
    bridge.position = new Vector3(0, -0.2, 6.8);
    const slope = CreateBox("Slope", { width: 2.8, height: 0.4, depth: 7.6 }, scene);
    slope.position = new Vector3(7, 0.63, 28.3);
    slope.rotation.x = 0.24;
    course.plank(bridge, slope);

    const ferry = CreateBox("Ferry", { width: 3.2, height: 0.4, depth: 3.2 }, scene);
    ferry.position = new Vector3(0.6, -0.2, 36.5);
    course.ferry(ferry, new Vector3(-3, -0.2, 36.5), 5);

    const flag = CreateCylinder("Flag", { height: 2.2, diameter: 0.12, tessellation: 10 }, scene);
    flag.position = new Vector3(8.4, 1.1, 34.5);
    course.flag(flag);

    const gate = CreateTorus("Gate", { diameter: 3, thickness: 0.34, tessellation: 44 }, scene);
    gate.position = new Vector3(-10.5, 1.2, 38);
    gate.rotation = new Vector3(Math.PI / 2, 0.5, 0);
    course.finish(gate);

    course.scatter([
      [0, 0, 5],
      [0, 0, 8.5],
      [-1.6, 0, 13.5],
      [6.2, 0.9, 15.5],
      [7, 1.7, 22.5],
      [7, 0.9, 28],
      [9, 0, 37.5],
      [5, 0, 38],
      [-1.2, 0, 36.5],
    ]);
    looks.plant(-2.6, 0, -1.6, 1.2);
    looks.plant(2.7, 0, 1.7, 0.9);
    looks.plant(-2.2, 0, 14.6);
    looks.plant(8.6, 1.7, 23.4, 0.8);
    looks.plant(10, 0, 34.6, 1.3);
    looks.plant(5.6, 0, 39.3, 1.1);
    looks.plant(-8, 0, 34.3, 1.2);
    looks.plant(-12, 0, 35.6, 0.9);
  },
};
