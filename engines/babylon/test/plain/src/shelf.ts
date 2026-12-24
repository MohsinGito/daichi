import {
  Color3,
  Color4,
  DirectionalLight,
  type Engine,
  FreeCamera,
  HemisphericLight,
  type Mesh,
  MeshBuilder,
  NodeMaterial,
  ParticleSystem,
  PBRMaterial,
  Quaternion,
  Scene,
  Sprite,
  SpriteManager,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { AdvancedDynamicTexture, Button, Control, TextBlock } from "@babylonjs/gui";

/** Toys on a shelf, one for each way Babylon.js code makes, places and paints things. */
export class Shelf {
  readonly scene: Scene;
  readonly hero: Mesh;
  /** How far the game's own loop has moved it, in ms. */
  ms = 0;
  score = 0;
  private readonly words: TextBlock;
  private readonly keys = new Set<string>();

  constructor(engine: Engine) {
    const scene = new Scene(engine);
    this.scene = scene;
    scene.clearColor = new Color4(0.13, 0.19, 0.25, 1);
    const camera = new FreeCamera("Camera", new Vector3(0, 4, -10), scene);
    camera.setTarget(new Vector3(0, 1, 0));
    const sky = new HemisphericLight("Sky", new Vector3(0, 1, 0), scene);
    sky.intensity = 0.6;
    const sun = new DirectionalLight("Sun", new Vector3(-1, -2, 1), scene);
    sun.intensity = 0.8;

    const floor = MeshBuilder.CreateGround("Floor", { width: 14, height: 8 }, scene);
    const wood = new StandardMaterial("wood", scene);
    wood.diffuseColor = new Color3(0.5, 0.36, 0.25);
    wood.specularColor = Color3.Black();
    floor.material = wood;

    const crate = MeshBuilder.CreateBox("Crate", { size: 1.2 }, scene);
    crate.position = new Vector3(-4, 0.6, 1);
    crate.rotation.y = Math.PI / 6;
    const red = new StandardMaterial("red", scene);
    red.diffuseColor = Color3.FromHexString("#d9523f");
    crate.material = red;
    const twin = crate.createInstance("Twin");
    twin.position.set(-4, 0.6, -1.5);

    for (let i = 0; i < 3; i++) {
      const ball = MeshBuilder.CreateSphere("Ball", { diameter: 0.9 }, scene);
      ball.position = new Vector3(-1.6 + i * 1.1, 0.45, -2);
    }

    const pillar = MeshBuilder.CreateCylinder("Pillar", { height: 2, diameter: 0.7 }, scene);
    pillar.position.x = 4;
    pillar.position.y = 1;
    pillar.position.z = 1.5;
    const gold = new PBRMaterial("gold", scene);
    gold.albedoColor = new Color3(1, 0.77, 0.34);
    gold.metallic = 0.2;
    gold.roughness = 0.4;
    pillar.material = gold;

    const toy = new TransformNode("Toy", scene);
    toy.position = new Vector3(1.5, 0, 1.5);
    toy.scaling = new Vector3(1.2, 1.2, 1.2);
    const body = MeshBuilder.CreateBox("Body", { width: 1, height: 0.8, depth: 0.6 }, scene);
    body.parent = toy;
    body.position.y = 0.4;
    const head = MeshBuilder.CreateIcoSphere("Head", { radius: 0.35, flat: true }, scene);
    head.parent = toy;
    head.position.set(0, 1.1, 0);

    const kite = MeshBuilder.CreatePlane("Kite", { size: 1.1 }, scene);
    kite.position.set(-2, 2.8, 1);
    kite.rotationQuaternion = Quaternion.RotationYawPitchRoll(0.2, 0, Math.PI / 4);
    const paint = new NodeMaterial("paint", scene);
    paint.setToDefault();
    paint.build();
    paint.backFaceCulling = false;
    kite.material = paint;

    const pictures = new SpriteManager("Pictures", "ball.png", 4, { width: 64, height: 64 }, scene);
    const bubble = new Sprite("Bubble", pictures);
    bubble.position = new Vector3(0.4, 2.9, 0);
    bubble.width = 0.8;
    bubble.height = 0.8;

    const smoke = new ParticleSystem("Smoke", 60, scene);
    smoke.particleTexture = new Texture("ball.png", scene);
    smoke.emitter = new Vector3(4, 2.1, 1.5);
    smoke.emitRate = 12;
    smoke.minSize = 0.1;
    smoke.maxSize = 0.25;
    smoke.gravity = new Vector3(0, 1, 0);
    smoke.start();

    const sign = MeshBuilder.CreatePlane("Sign", { width: 2, height: 1 }, scene);
    sign.position.set(-1, 1.4, 2.5);
    const onSign = AdvancedDynamicTexture.CreateForMesh(sign, 512, 256);
    const price = new TextBlock("Price", "TOYS");
    price.color = "#ffd34d";
    price.fontSize = 120;
    onSign.addControl(price);

    const hud = AdvancedDynamicTexture.CreateFullscreenUI("Hud", true, scene);
    this.words = new TextBlock("Score", "Score 0");
    this.words.color = "white";
    this.words.fontSize = 24;
    this.words.left = "20px";
    this.words.top = "14px";
    this.words.textHorizontalAlignment = Control.HORIZONTAL_ALIGNMENT_LEFT;
    this.words.textVerticalAlignment = Control.VERTICAL_ALIGNMENT_TOP;
    hud.addControl(this.words);
    const more = Button.CreateSimpleButton("More", "More");
    more.width = "90px";
    more.height = "36px";
    more.color = "white";
    more.background = "#3c6e47";
    more.verticalAlignment = Control.VERTICAL_ALIGNMENT_BOTTOM;
    more.top = "-16px";
    more.onPointerUpObservable.add(() => this.addScore(1));
    hud.addControl(more);

    this.hero = MeshBuilder.CreateCapsule("Hero", { height: 1.4, radius: 0.35 }, scene);
    this.hero.position = new Vector3(2.4, 0.7, -1.8);
    const blue = new StandardMaterial("blue", scene);
    blue.diffuseColor = new Color3(0.3, 0.55, 0.95);
    this.hero.material = blue;

    addEventListener("keydown", (e) => this.keys.add(e.code));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
  }

  update(ms: number) {
    this.ms += ms;
    if (this.keys.has("ArrowRight")) this.hero.position.x += ms * 0.003;
  }

  addScore(points: number) {
    this.score += points;
    this.words.text = `Score ${this.score}`;
    return this.score;
  }
}
