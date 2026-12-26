import { contentFromFiles } from "@daichi/runtime/content/content";
import type { Json } from "@daichi/runtime/content/json";
import { ContentStore } from "@daichi/runtime/content/store";
import type { Mesh, MeshStandardMaterial, Object3D } from "three";
import { Group, PerspectiveCamera, Scene } from "three";
import { describe, expect, it } from "vitest";
import { Assets } from "./assets";
import { FeelPlayer } from "./feel";
import { Loop } from "./loop";
import { buildActor, data, fillActor, loadScene, type WorldCtx } from "./world";

const files: Record<string, Json> = {
  "/src/theme.json": { color: { flame: "#FF9A3C" } },
  "/src/actors/chest.actor.json": {
    id: "chest",
    kind: "actor",
    props: { tier: { type: "number", default: 1 } },
    root: {
      name: "Chest",
      type: "group",
      children: [
        { name: "Body", type: "mesh", primitive: "box", material: { color: "flame" } },
        {
          name: "Lid",
          bind: "lid",
          type: "mesh",
          primitive: "box",
          transform: { pos: [0, 0.6, 0] },
        },
      ],
    },
  },
  "/src/ui/badge.actor.json": {
    id: "badge",
    kind: "actor",
    root: { name: "Badge", type: "shape", shape: "circle", fill: "#ffffff", size: [1, 1] },
  },
  "/src/scenes/arena.scene.json": {
    id: "arena",
    kind: "scene",
    dim: "3d",
    camera: { type: "camera", fov: 60, bg: "#101820", transform: { pos: [0, 5, 10] } },
    root: {
      type: "group",
      children: [
        {
          name: "Floor",
          type: "mesh",
          primitive: "plane",
          transform: { pos: [1, 2, 3], rot: [-90, 0, 0], scale: 20 },
        },
        {
          name: "Sign",
          type: "shape",
          shape: "rect",
          fill: "flame",
          transform: { pos: [4, 5], rot: 45 },
        },
        { name: "Chest", actor: "chest", transform: { pos: [2, 0, -1] }, props: { tier: 2 } },
        { name: "Badge", actor: "badge" },
        { name: "Sun", type: "light", light: "directional", intensity: 3 },
        { name: "Hidden", type: "group", visible: false },
      ],
    },
  },
};

function setup() {
  const store = new ContentStore(contentFromFiles(structuredClone(files)));
  const loop = new Loop();
  const ctx: WorldCtx = {
    runtime: store,
    assets: new Assets(() => store.content),
    loop,
    unit: 100,
  };
  return { ctx, store, loop, scene: new Scene(), camera: new PerspectiveCamera() };
}

const deg = (r: number) => Math.round((r * 180) / Math.PI);

describe("content in Three.js", () => {
  it("builds a scene file into the THREE.Scene with transforms", () => {
    const { ctx, scene, camera } = setup();
    const h = loadScene(ctx, "arena", scene, camera);
    expect(h.root.parent).toBe(scene);
    const floor = h.get("Floor") as Object3D;
    expect(floor.position.toArray()).toEqual([1, 2, 3]);
    expect(deg(floor.rotation.x)).toBe(-90);
    expect(floor.scale.toArray()).toEqual([20, 20, 20]);
    const sign = h.get("sign") as Object3D;
    expect(sign.position.toArray()).toEqual([4, 5, 0]);
    expect(deg(sign.rotation.z)).toBe(45);
    expect(h.get("Hidden")?.visible).toBe(false);
    // Camera and background from the file.
    expect(camera.position.toArray()).toEqual([0, 5, 10]);
    expect(camera.fov).toBe(60);
    expect(scene.background).toBeTruthy();
  });

  it("builds actors it places with origins and bind lookups", () => {
    const { ctx, scene, camera } = setup();
    const h = loadScene(ctx, "arena", scene, camera);
    const chest = h.get("Chest") as Object3D;
    expect(data(chest).daichiOrigin).toEqual({
      file: "/src/scenes/arena.scene.json",
      pointer: "/root/children/2",
    });
    const inner = chest.children.find((c) => data(c).daichiName === "Chest") as Object3D;
    expect(data(inner).daichiOrigin).toEqual({
      file: "/src/actors/chest.actor.json",
      pointer: "/root",
    });
    const lid = h.get("lid") as Object3D;
    expect(data(lid).daichiBind).toBe("lid");
    expect(data(lid).daichiOrigin?.pointer).toBe("/root/children/1");
    expect(lid.position.y).toBeCloseTo(0.6);
    const body = h.get("Body") as Object3D;
    const mesh = body.children[0] as Mesh;
    expect(data(mesh).daichiVisual).toBe(true);
    expect((mesh.material as MeshStandardMaterial).color.getHex()).toBe(0xff9a3c);
    const badge = h.get("Badge") as Object3D;
    expect(data(badge.children[0] as Object3D).daichiOrigin?.file).toBe("/src/ui/badge.actor.json");
    expect(data(h.get("Floor") as Object3D).daichiOrigin?.pointer).toBe("/root/children/0");
  });

  it("builds a scene again from its changed file", () => {
    const { ctx, store, scene, camera } = setup();
    const h = loadScene(ctx, "arena", scene, camera);
    store.patch("/src/scenes/arena.scene.json", [
      { op: "replace", path: "/root/children/0/transform/pos", value: [7, 8, 9] },
    ]);
    h.rebuild();
    expect(h.get("Floor")?.position.toArray()).toEqual([7, 8, 9]);
  });

  it("builds actors as instances and fills them again in place", () => {
    const { ctx, store } = setup();
    const chest = buildActor(ctx, "chest");
    expect(data(chest).daichiActor).toBe("chest");
    const holder = new Group();
    holder.add(chest);
    chest.position.set(5, 0, 0);
    store.patch("/src/actors/chest.actor.json", [
      { op: "replace", path: "/root/children/1/transform/pos", value: [0, 2, 0] },
    ]);
    fillActor(ctx, chest);
    expect(chest.parent).toBe(holder);
    expect(chest.position.x).toBe(5);
    const lid = chest.getObjectByName("Lid") as Object3D;
    expect(lid.position.y).toBe(2);
  });
});

describe("the loader's clock", () => {
  it("stops for a moment in a hit-stop", () => {
    const loop = new Loop();
    expect(loop.tick(0.016)).toBeCloseTo(0.016);
    loop.slow(0, 50);
    expect(loop.tick(0.02)).toBe(0);
    loop.tick(0.04);
    expect(loop.tick(0.02)).toBeCloseTo(0.02);
  });

  it("plays squash and punch on a bound node and restores it", () => {
    const { ctx, loop } = setup();
    const chest = buildActor(ctx, "chest");
    const lid = chest.getObjectByName("Lid") as Object3D;
    const feel = new FeelPlayer(ctx, {
      camera: () => new PerspectiveCamera(),
      canvas: () => undefined,
      overlay: () => undefined,
      world: () => undefined,
      sound: () => {},
    });
    feel.play(
      {
        id: "chest.open",
        target: "at",
        layers: [
          { t: 0, type: "squash", target: "lid", amount: 0.2, duration: 100 },
          { t: 0, type: "punch", target: "lid", offset: [0, -50], duration: 100 },
        ],
      },
      { at: chest },
    );
    loop.tick(0.05);
    expect(lid.scale.x).toBeGreaterThan(1.1);
    expect(lid.position.y).toBeGreaterThan(0.6);
    loop.tick(0.06);
    expect(lid.scale.toArray()).toEqual([1, 1, 1]);
    expect(lid.position.y).toBeCloseTo(0.6);
  });
});
