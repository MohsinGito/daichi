import type { Camera } from "@babylonjs/core/Cameras/camera";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { Layer } from "@babylonjs/core/Layers/layer";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import "@babylonjs/core/Meshes/instancedMesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

/** From where the sun shines. */
const SUN = new Vector3(-9, 20, -7);

/** The evening every course is in: its light, sky and shadows, and what things are painted with. */
export class Looks {
  readonly grass: StandardMaterial;
  readonly rock: StandardMaterial;
  readonly wood: StandardMaterial;
  readonly red: StandardMaterial;
  readonly gold: StandardMaterial;
  readonly glow: GlowLayer;
  private readonly sun: DirectionalLight;
  private readonly shadows: ShadowGenerator;
  private readonly tree: Mesh[] = [];

  constructor(private readonly scene: Scene) {
    scene.clearColor = new Color4(1, 0.8, 0.66, 1);
    scene.fogMode = 3;
    scene.fogColor = new Color3(1, 0.8, 0.68);
    scene.fogStart = 34;
    scene.fogEnd = 95;
    const sky = new Layer("Sky", null, scene, true);
    sky.texture = this.evening();

    const air = new HemisphericLight("Air", new Vector3(0, 1, 0), scene);
    air.intensity = 0.72;
    air.diffuse = new Color3(1, 0.95, 0.96);
    air.groundColor = new Color3(0.8, 0.56, 0.66);
    this.sun = new DirectionalLight("Sun", new Vector3(9, -20, 7), scene);
    this.sun.intensity = 0.85;
    this.sun.diffuse = new Color3(1, 0.9, 0.72);
    this.sun.autoUpdateExtends = false;
    this.sun.orthoLeft = this.sun.orthoBottom = -20;
    this.sun.orthoRight = this.sun.orthoTop = 20;
    this.sun.shadowMinZ = 1;
    this.sun.shadowMaxZ = 60;
    this.shadows = new ShadowGenerator(2048, this.sun);
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.bias = 0.002;
    this.shadows.normalBias = 0.02;
    this.shadows.darkness = 0.25;
    this.glow = new GlowLayer("Glow", scene, { mainTextureRatio: 0.5, blurKernelSize: 40 });
    this.glow.intensity = 0.5;

    const matt = (name: string, color: string) => {
      const paint = new StandardMaterial(name, scene);
      paint.diffuseColor = Color3.FromHexString(color);
      paint.specularColor = Color3.Black();
      return paint;
    };
    this.grass = matt("Grass", "#6fb757");
    this.rock = matt("Rock", "#c79a90");
    this.wood = matt("Wood", "#c98650");
    this.red = matt("Red", "#e2523f");
    this.gold = matt("Gold", "#f2b02e");
    this.gold.emissiveColor = Color3.FromHexString("#4a2800");
    this.clouds();
  }

  /** Keeps the shadows sharp around where the player is. */
  follow(at: Vector3): void {
    this.sun.position = at.add(SUN);
  }

  /** It throws a shadow, and others fall on it. */
  shade(...meshes: AbstractMesh[]): void {
    for (const mesh of meshes) {
      this.shadows.addShadowCaster(mesh);
      // A copy takes this from the mesh it is a copy of.
      if (!mesh.isAnInstance) mesh.receiveShadows = true;
    }
  }

  /** An island's top becomes grass, with rock hanging under it. */
  island(top: Mesh): void {
    top.material = this.grass;
    const { x, y, z } = top.getBoundingInfo().boundingBox.extendSize;
    const deep = 1.2 + Math.min(x, z) * 0.7;
    const under = CreateCylinder(
      "Rock",
      { height: deep, diameterTop: 1.9, diameterBottom: 0.7, tessellation: 9 },
      this.scene,
    );
    under.convertToFlatShadedMesh();
    under.parent = top;
    under.position.y = -y - deep / 2 + 0.02;
    under.scaling.set(x, 1, z);
    under.material = this.rock;
    this.shade(top, under);
  }

  /** A little tree. They are all copies of one. */
  plant(x: number, y: number, z: number, size = 1): void {
    if (this.tree.length === 0) this.tree.push(...this.firstTree());
    const tree = new TransformNode("Tree", this.scene);
    tree.position.set(x, y, z);
    tree.scaling.setAll(size);
    tree.rotation.y = x * 7 + z;
    for (const part of this.tree) {
      const copy = part.createInstance(part.name);
      copy.parent = tree;
      this.shade(copy);
    }
  }

  private firstTree(): Mesh[] {
    const { scene } = this;
    const trunk = CreateCylinder("Trunk", { height: 0.9, diameter: 0.22, tessellation: 7 }, scene);
    trunk.position.y = 0.4;
    trunk.bakeCurrentTransformIntoVertices();
    trunk.material = this.wood;
    const crown = CreateIcoSphere("Crown", { radius: 0.62, subdivisions: 2, flat: true }, scene);
    crown.position.y = 1.25;
    crown.scaling.y = 1.15;
    crown.bakeCurrentTransformIntoVertices();
    crown.material = this.crowns();
    for (const part of [trunk, crown]) part.isVisible = false;
    return [trunk, crown];
  }

  private crowns(): StandardMaterial {
    const leaves = new StandardMaterial("Leaves", this.scene);
    leaves.diffuseColor = new Color3(0.93, 0.47, 0.36);
    leaves.specularColor = Color3.Black();
    return leaves;
  }

  /** Lavender above, peach along the clouds. */
  private evening(): DynamicTexture {
    const sky = new DynamicTexture("Evening", { width: 4, height: 256 }, this.scene, false);
    const paint = sky.getContext();
    const down = paint.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, "#8f8ce6");
    down.addColorStop(0.35, "#e9a2c4");
    down.addColorStop(0.7, "#ffbf9c");
    down.addColorStop(1, "#ffe0b0");
    paint.fillStyle = down;
    paint.fillRect(0, 0, 4, 256);
    sky.update();
    return sky;
  }

  /** Far below, so one sees how high the islands are. */
  private clouds(): void {
    const puff = CreateSphere("Cloud", { diameter: 2, segments: 10 }, this.scene);
    const white = new StandardMaterial("Cloud", this.scene);
    white.diffuseColor = new Color3(1, 0.96, 0.95);
    white.emissiveColor = new Color3(0.42, 0.3, 0.32);
    white.specularColor = Color3.Black();
    puff.material = white;
    puff.isVisible = false;
    // The same sky each time.
    let seed = 5;
    const any = (from: number, to: number) => {
      seed = (seed * 16807) % 2147483647;
      return from + (seed / 2147483647) * (to - from);
    };
    for (let i = 0; i < 26; i++) {
      const [x, y, z, size] = [any(-34, 34), any(-17, -11), any(-14, 78), any(1.6, 4)];
      for (let part = -1; part <= 1; part++) {
        const copy = puff.createInstance("Cloud");
        copy.position.set(x + part * size * 1.1, y - Math.abs(part) * size * 0.25, z);
        copy.scaling.set(size, size * 0.55, size * 0.8).scaleInPlace(part === 0 ? 1.2 : 0.85);
        copy.freezeWorldMatrix();
      }
    }
  }
}

/** The camera behind the marble: it follows, and shows more of an upright phone's narrow picture. */
export const wider = (camera: Camera): number => {
  const { width, height } = {
    width: camera.getEngine().getRenderWidth(),
    height: camera.getEngine().getRenderHeight(),
  };
  return width < height ? 1.4 : 1;
};
