import {
  type AppBase,
  Color,
  Entity,
  MeshInstance,
  SHADOW_PCF5_32F,
  TONEMAP_ACES2,
} from "playcanvas";
import type { Assets } from "./assets";
import { gable, glow, paint, pictured } from "./looks";
import { CameraRig } from "./scripts/camera-rig";
import { Gull } from "./scripts/gull";
import { Turn } from "./scripts/turn";
import { Waves } from "./scripts/waves";

/** The houses along the quay, from left to right. */
const HOUSES = [
  { x: -22, z: -25, wide: 4.4, high: 4.2, wall: "#e2745d", roof: "#7c3b3b" },
  { x: -17, z: -26, wide: 3.8, high: 5.6, wall: "#f0c987", roof: "#8a5a34" },
  { x: -12.6, z: -25, wide: 3.6, high: 4.6, wall: "#79a9a3", roof: "#3a4560" },
  { x: -8, z: -26, wide: 4.6, high: 6.2, wall: "#f5e3c3", roof: "#c65b4b" },
  { x: -3.2, z: -25, wide: 3.7, high: 4.4, wall: "#c65b4b", roof: "#5b2f36" },
  { x: 1, z: -26, wide: 3.6, high: 5.4, wall: "#8fb7c9", roof: "#3a4560" },
  { x: 5.4, z: -25, wide: 4.2, high: 4.2, wall: "#f0b15e", roof: "#8a4a34" },
];

const CLOUDS = [
  { x: -30, y: 21, z: -75, wide: 17 },
  { x: 4, y: 27, z: -78, wide: 13 },
  { x: 33, y: 23, z: -76, wide: 19 },
  { x: -12, y: 38, z: -78, wide: 15 },
  { x: 24, y: 42, z: -76, wide: 12 },
];

/** Everything around the ship: light, sea, the quay and what stands and flies there. */
export function makeHarbour(app: AppBase, assets: Assets): { camera: CameraRig } {
  app.scene.ambientLight = new Color(0.56, 0.5, 0.56);
  app.scene.fog.type = "linear";
  app.scene.fog.color = new Color(0.97, 0.75, 0.58);
  app.scene.fog.start = 30;
  app.scene.fog.end = 95;

  const sun = new Entity("Sun");
  sun.addComponent("light", {
    type: "directional",
    color: new Color(1, 0.86, 0.68),
    intensity: 2.1,
    castShadows: true,
    shadowDistance: 60,
    shadowResolution: 2048,
    shadowType: SHADOW_PCF5_32F,
    shadowBias: 0.25,
    normalOffsetBias: 0.08,
  });
  sun.setEulerAngles(48, 38, 0);
  app.root.addChild(sun);

  const camera = new Entity("Camera");
  camera.addComponent("camera", {
    clearColor: new Color(0.97, 0.75, 0.58),
    fov: 40,
    farClip: 160,
    toneMapping: TONEMAP_ACES2,
  });
  camera.addComponent("audiolistener");
  camera.addComponent("script");
  const rig = camera.script?.create(CameraRig) as CameraRig;
  app.root.addChild(camera);

  const sea = new Entity("Sea");
  sea.addComponent("script");
  sea.script?.create(Waves, { properties: { height: 0.16, speed: 1 } });
  app.root.addChild(sea);

  const evening = new Entity("Evening sun");
  evening.addComponent("render", {
    type: "sphere",
    material: glow("#ffe9bd"),
    castShadows: false,
  });
  evening.setLocalPosition(17, 13, -80);
  evening.setLocalScale(9, 9, 1);
  app.root.addChild(evening);

  for (const { x, y, z, wide } of CLOUDS) {
    const cloud = new Entity("Cloud");
    cloud.setLocalPosition(x, y, z);
    app.root.addChild(cloud);
    for (const [beside, high] of [
      [-0.32, 0.17],
      [0, 0.28],
      [0.34, 0.2],
    ] as const) {
      const puff = new Entity("Cloud puff");
      puff.addComponent("render", {
        type: "sphere",
        material: glow("#ffd9bd"),
        castShadows: false,
      });
      puff.setLocalPosition(beside * wide, (high * wide) / 4, 0);
      puff.setLocalScale(wide * 0.5, wide * high, 1);
      cloud.addChild(puff);
    }
  }

  const hills = new Entity("Hills");
  hills.addComponent("render", { type: "sphere", material: paint("#8d7f9c", 0) });
  hills.setLocalPosition(-26, -6, -62);
  hills.setLocalScale(60, 26, 14);
  app.root.addChild(hills);
  const island = new Entity("Island");
  island.addComponent("render", { type: "sphere", material: paint("#7f8f86", 0) });
  island.setLocalPosition(24, -3, -40);
  island.setLocalScale(22, 9, 12);
  app.root.addChild(island);

  const quay = new Entity("Quay");
  quay.addComponent("render", { type: "box", material: paint("#b9a48c") });
  quay.setLocalPosition(-9, 0, -26);
  quay.setLocalScale(36, 1.6, 8);
  app.root.addChild(quay);
  for (const { x, z, wide, high, wall, roof } of HOUSES) {
    const house = new Entity("House");
    house.setLocalPosition(x, 0.8, z);
    app.root.addChild(house);
    const walls = new Entity("Walls");
    walls.addComponent("render", { type: "box", material: paint(wall) });
    walls.setLocalPosition(0, high / 2, 0);
    walls.setLocalScale(wide, high, 4);
    house.addChild(walls);
    const top = new Entity("Roof");
    top.addComponent("render", {
      meshInstances: [
        new MeshInstance(gable(app.graphicsDevice, wide + 0.7, wide * 0.55, 4.6), paint(roof)),
      ],
    });
    top.setLocalPosition(0, high - 0.05, 0);
    house.addChild(top);
    for (let i = 0; i < 2; i++) {
      const pane = new Entity("House window");
      pane.addComponent("render", { type: "box", material: glow("#ffd98a") });
      pane.setLocalPosition((i - 0.5) * wide * 0.45, high * 0.58, 2.02);
      pane.setLocalScale(0.7, 1, 0.08);
      house.addChild(pane);
    }
  }

  const pier = new Entity("Pier");
  pier.addComponent("render", { type: "box", material: paint("#9a6a42") });
  pier.setLocalPosition(-6.4, 0.55, -3);
  pier.setLocalScale(4.4, 0.5, 14);
  app.root.addChild(pier);
  for (let i = 0; i < 5; i++) {
    const post = new Entity("Post");
    post.addComponent("render", { type: "cylinder", material: paint("#6e4527") });
    post.setLocalPosition(-4.3, 0.4, 3.4 - i * 3);
    post.setLocalScale(0.42, 2.2, 0.42);
    app.root.addChild(post);
  }
  const waiting = new Entity("Waiting crate");
  waiting.addComponent("render", { type: "box", material: pictured(assets.picture.crate) });
  waiting.setLocalPosition(-7.3, 1.35, 1.4);
  waiting.setLocalEulerAngles(0, 24, 0);
  waiting.setLocalScale(1.1, 1.1, 1.1);
  app.root.addChild(waiting);
  const parcel = new Entity("Waiting parcel");
  parcel.addComponent("render", { type: "box", material: pictured(assets.picture.tall) });
  parcel.setLocalPosition(-7.1, 1.4, -0.4);
  parcel.setLocalEulerAngles(0, -12, 0);
  parcel.setLocalScale(0.8, 1.2, 0.9);
  app.root.addChild(parcel);

  const lighthouse = new Entity("Lighthouse");
  lighthouse.setLocalPosition(17, 0.6, -31);
  app.root.addChild(lighthouse);
  const tower = new Entity("Tower");
  tower.addComponent("render", { type: "cylinder", material: paint("#fff3dc") });
  tower.setLocalPosition(0, 5, 0);
  tower.setLocalScale(2.6, 10, 2.6);
  lighthouse.addChild(tower);
  for (const y of [3, 6.4]) {
    const ring = new Entity("Ring");
    ring.addComponent("render", { type: "cylinder", material: paint("#d9534a") });
    ring.setLocalPosition(0, y, 0);
    ring.setLocalScale(2.66, 1.5, 2.66);
    lighthouse.addChild(ring);
  }
  const lamp = new Entity("Lamp room");
  lamp.addComponent("render", { type: "cylinder", material: paint("#ffe08a", 0.9) });
  lamp.setLocalPosition(0, 10.7, 0);
  lamp.setLocalScale(1.7, 1.4, 1.7);
  lighthouse.addChild(lamp);
  const cap = new Entity("Lighthouse roof");
  cap.addComponent("render", { type: "cone", material: paint("#d9534a") });
  cap.setLocalPosition(0, 12.1, 0);
  cap.setLocalScale(2.5, 1.5, 2.5);
  lighthouse.addChild(cap);

  const buoy = new Entity("Buoy");
  buoy.addComponent("render", { type: "cone", material: paint("#d9534a", 0.6) });
  buoy.setLocalPosition(5.6, 0.5, -7);
  buoy.setLocalScale(1, 1.5, 1);
  buoy.addComponent("script");
  buoy.script?.create(Turn, { properties: { lean: 9, seconds: 3.4 } });
  app.root.addChild(buoy);

  for (const [i, far] of [6, 9, 13].entries()) {
    const gull = new Entity("Gull");
    gull.addComponent("script");
    gull.script?.create(Gull, {
      properties: { far, high: 7.5 + i * 2.4, seconds: 11 + i * 4, start: i * 0.37 },
    });
    app.root.addChild(gull);
  }
  return { camera: rig };
}
