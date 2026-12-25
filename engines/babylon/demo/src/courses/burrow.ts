import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Plan } from "../course";

/** Bumbles walk here, and the ferries go up. */
export const burrow: Plan = {
  id: "burrow",
  name: "Bumble Burrow",
  par: 34,
  build(course) {
    const { scene, looks } = course;

    const start = CreateCylinder("Start", { height: 1, diameter: 7, tessellation: 26 }, scene);
    start.position = new Vector3(0, -0.5, 0);
    const middle = CreateCylinder("Middle", { height: 1, diameter: 7, tessellation: 26 }, scene);
    middle.position = new Vector3(0, -0.5, 20);
    const nest = CreateCylinder("Nest", { height: 1, diameter: 8, tessellation: 28 }, scene);
    nest.position = new Vector3(0, 2.5, 35);
    const perch = CreateCylinder("Perch", { height: 1, diameter: 5.5, tessellation: 22 }, scene);
    perch.position = new Vector3(0, 2.5, 51);
    const top = CreateCylinder("Top", { height: 1, diameter: 7.5, tessellation: 28 }, scene);
    top.position = new Vector3(0, 6.3, 59);
    course.island(start, middle, nest, perch, top);

    const deck = CreateBox("Deck", { width: 5.6, height: 0.4, depth: 13.4 }, scene);
    deck.position = new Vector3(0, -0.2, 9.9);
    course.plank(deck);

    const lift = CreateBox("Lift", { width: 3, height: 0.4, depth: 3 }, scene);
    lift.position = new Vector3(0, -0.2, 25.2);
    course.ferry(lift, new Vector3(0, 2.8, 29.2), 6);
    const left = CreateBox("Left ferry", { width: 3.4, height: 0.4, depth: 3 }, scene);
    left.position = new Vector3(-2.4, 2.8, 41.3);
    course.ferry(left, new Vector3(2.4, 2.8, 41.3), 7);
    const right = CreateBox("Right ferry", { width: 3.4, height: 0.4, depth: 3 }, scene);
    right.position = new Vector3(-2.4, 2.8, 45.6);
    course.ferry(right, new Vector3(2.4, 2.8, 45.6), 7, 0.9);

    const bumble = new TransformNode("Bumble 1", scene);
    bumble.position = new Vector3(-1.9, 0, 7.5);
    course.bumble(bumble, new Vector3(1.9, 0, 7.5), 2.4);
    const second = new TransformNode("Bumble 2", scene);
    second.position = new Vector3(1.9, 0, 12.5);
    course.bumble(second, new Vector3(-1.9, 0, 12.5), 2);
    const guard = new TransformNode("Bumble 3", scene);
    guard.position = new Vector3(-2.6, 3, 35);
    course.bumble(guard, new Vector3(2.6, 3, 35), 2.2);

    const flag = CreateCylinder("Flag", { height: 2.2, diameter: 0.12, tessellation: 10 }, scene);
    flag.position = new Vector3(2, 1.1, 19);
    course.flag(flag);
    const upper = CreateCylinder(
      "Upper flag",
      { height: 2.2, diameter: 0.12, tessellation: 10 },
      scene,
    );
    upper.position = new Vector3(2.4, 4.1, 37);
    course.flag(upper);

    const pad = CreateCylinder("Pad", { height: 0.16, diameter: 1.8, tessellation: 28 }, scene);
    pad.position = new Vector3(0, 3.08, 52);
    course.pad(pad, 15.5);

    const gate = CreateTorus("Gate", { diameter: 3, thickness: 0.34, tessellation: 44 }, scene);
    gate.position = new Vector3(0, 8, 60.4);
    gate.rotation = new Vector3(Math.PI / 2, 0, 0);
    course.finish(gate);

    course.scatter([
      [-2, 0, 5],
      [2, 0, 10],
      [-2, 0, 15],
      [-1.8, 0, 21],
      [0, 1.5, 27.2],
      [-2.4, 3, 33],
      [2.4, 3, 33],
      [0, 3, 41.3],
      [0, 3, 45.6],
      [0, 7.4, 55.4],
      [-2.2, 6.8, 58.6],
      [2.2, 6.8, 58.6],
    ]);
    looks.plant(-2.3, 0, -1.3, 1.1);
    looks.plant(2.4, 0, 0.8, 0.9);
    looks.plant(-2.4, 0, 18.6, 1.2);
    looks.plant(-2.7, 3, 36.8);
    looks.plant(-1.9, 3, 50.6, 0.8);
    looks.plant(-2.6, 6.8, 61, 1.1);
    looks.plant(2.8, 6.8, 60.8, 0.9);
  },
};
