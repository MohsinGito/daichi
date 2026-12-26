import {
  type AppBase,
  Asset,
  AssetListLoader,
  BLEND_NORMAL,
  CanvasFont,
  Color,
  Curve,
  Entity,
  SCALEMODE_BLEND,
  StandardMaterial,
  type Texture,
  Vec2,
  Vec3,
  Vec4,
} from "playcanvas";
import { Spin } from "./spin";
import { addSway } from "./sway";

/** Toys in a yard, one for each way PlayCanvas code makes, places and paints things. */
export class Yard {
  readonly hero: Entity;
  /** How far the game's own loop has moved it, in ms. */
  ms = 0;
  score = 0;
  private readonly words: Entity;
  private readonly keys = new Set<string>();

  static async load(app: AppBase) {
    const picture = new Asset("ball", "texture", { url: "ball.png" });
    const pop = new Asset("pop", "audio", { url: "pop.wav" });
    await new Promise<void>((done) => {
      new AssetListLoader([picture, pop], app.assets).load(() => done());
    });
    return new Yard(app, picture, pop);
  }

  constructor(app: AppBase, picture: Asset, pop: Asset) {
    app.scene.ambientLight = new Color(0.35, 0.38, 0.45);

    const camera = new Entity("Camera");
    camera.addComponent("camera", { clearColor: new Color(0.13, 0.19, 0.25), fov: 45 });
    camera.setPosition(0, 4, 10);
    camera.lookAt(0, 1, 0);
    app.root.addChild(camera);

    const sun = new Entity("Sun");
    sun.addComponent("light", {
      type: "directional",
      intensity: 1.5,
      castShadows: true,
      shadowDistance: 25,
      shadowBias: 0.2,
      normalOffsetBias: 0.1,
    });
    sun.setEulerAngles(50, 30, 0);
    app.root.addChild(sun);

    const lamp = new Entity("Lamp");
    lamp.addComponent("light", { type: "omni", color: [1, 0.6, 0.2], range: 5 });
    lamp.setLocalPosition(-1, 1, 1);
    app.root.addChild(lamp);

    const wood = new StandardMaterial();
    wood.diffuse = new Color(0.5, 0.36, 0.25);
    wood.update();
    const floor = new Entity("Floor");
    floor.addComponent("render", { type: "plane", material: wood });
    floor.setLocalScale(14, 1, 8);
    app.root.addChild(floor);

    const red = new StandardMaterial();
    red.diffuse.set(0.85, 0.32, 0.25);
    red.gloss = 0.6;
    red.update();
    const crate = new Entity("Crate");
    crate.addComponent("render", { type: "box", material: red });
    crate.setLocalPosition(-4, 0.6, -1);
    crate.setLocalEulerAngles(0, 135, 0);
    crate.setLocalScale(1.2, 1.2, 1.2);
    app.root.addChild(crate);
    const twin = crate.clone();
    twin.name = "Twin";
    twin.setLocalPosition(-4, 0.6, 1.5);
    app.root.addChild(twin);

    for (let i = 0; i < 3; i++) {
      const ball = new Entity("Ball");
      ball.addComponent("render", { type: "sphere" });
      ball.setLocalPosition(-1.6 + i * 1.1, 0.45, 2);
      ball.setLocalScale(0.9, 0.9, 0.9);
      app.root.addChild(ball);
    }

    const gold = new StandardMaterial();
    gold.diffuse = new Color().fromString("#ffc457");
    gold.useMetalness = true;
    gold.metalness = 0.2;
    gold.update();
    const pillar = new Entity("Pillar");
    app.root.addChild(pillar);
    pillar.addComponent("render", { type: "cylinder" });
    pillar.render!.material = gold;
    pillar.setLocalScale(new Vec3(0.7, 2, 0.7));
    pillar.setPosition(new Vec3(4, 1, -1.5));

    const toy = new Entity("Toy");
    toy.setLocalPosition(1.5, 0, -1.5);
    toy.addComponent("script");
    toy.script!.create(Spin, { properties: { speed: 20 } });
    app.root.addChild(toy);
    const body = new Entity("Body");
    body.addComponent("render", { type: "box" });
    body.setLocalPosition(0, 0.4, 0);
    body.setLocalScale(1, 0.8, 0.6);
    toy.addChild(body);
    const head = new Entity("Head");
    head.addComponent("render", { type: "cone" });
    head.setLocalScale(0.6, 0.6, 0.6);
    toy.addChild(head);
    head.setPosition(1.5, 1.1, -1.5);

    const paper = new StandardMaterial();
    paper.emissive = new Color(1, 1, 1);
    paper.emissiveMap = picture.resource as Texture;
    paper.opacityMap = picture.resource as Texture;
    paper.opacityMapChannel = "a";
    paper.blendType = BLEND_NORMAL;
    paper.update();
    const kite = new Entity("Kite");
    kite.addComponent("render", { type: "plane", material: paper });
    kite.setLocalPosition(-2, 2.4, -1);
    kite.setLocalEulerAngles(90, 0, 0);
    addSway(app);
    kite.addComponent("script");
    kite.script!.create("sway", { attributes: { height: 0.2 } });
    app.root.addChild(kite);

    const smoke = new Entity("Smoke");
    smoke.addComponent("particlesystem", {
      numParticles: 20,
      lifetime: 2,
      rate: 0.1,
      emitterExtents: new Vec3(0.2, 0, 0.2),
      colorMap: picture.resource,
      blendType: BLEND_NORMAL,
      scaleGraph: new Curve([0, 0.1, 1, 0.25]),
    });
    smoke.setLocalPosition(4, 2.1, -1.5);
    app.root.addChild(smoke);

    const font = new CanvasFont(app, { fontName: "sans-serif", fontSize: 64 });
    font.createTextures("0123456789 abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ");

    const sign = new Entity("Sign");
    sign.addComponent("screen", { screenSpace: false, resolution: new Vec2(200, 100) });
    sign.setLocalPosition(-1, 1.6, -2.5);
    sign.setLocalScale(0.012, 0.012, 0.012);
    app.root.addChild(sign);
    const price = new Entity("Price");
    price.addComponent("element", {
      type: "text",
      text: "TOYS",
      fontSize: 60,
      color: new Color(1, 0.83, 0.3),
      anchor: new Vec4(0.5, 0.5, 0.5, 0.5),
      pivot: new Vec2(0.5, 0.5),
    });
    price.element!.font = font as never;
    sign.addChild(price);

    const hud = new Entity("Hud");
    hud.addComponent("screen", {
      screenSpace: true,
      referenceResolution: new Vec2(640, 360),
      scaleMode: SCALEMODE_BLEND,
      scaleBlend: 0.5,
    });
    app.root.addChild(hud);
    this.words = new Entity("Score");
    this.words.addComponent("element", {
      type: "text",
      text: "Score 0",
      fontSize: 24,
      anchor: [0, 1, 0, 1],
      pivot: [0, 1],
    });
    this.words.setLocalPosition(20, -14, 0);
    this.words.element!.font = font as never;
    hud.addChild(this.words);
    const more = new Entity("More");
    more.addComponent("element", {
      type: "image",
      width: 90,
      height: 36,
      color: new Color(0.24, 0.43, 0.28),
      anchor: [0.5, 0, 0.5, 0],
      pivot: [0.5, 0],
      useInput: true,
    });
    more.addComponent("button", { imageEntity: more });
    more.setLocalPosition(0, 16, 0);
    more.button!.on("click", () => this.addScore(1));
    hud.addChild(more);
    const label = new Entity("Label");
    label.addComponent("element", {
      type: "text",
      text: "More",
      fontSize: 18,
      anchor: [0.5, 0.5, 0.5, 0.5],
      pivot: [0.5, 0.5],
    });
    label.element!.font = font as never;
    more.addChild(label);

    this.hero = new Entity("Hero");
    this.hero.addComponent("render", { type: "capsule" });
    this.hero.addComponent("sound", { positional: false });
    this.hero.sound!.addSlot("pop", { asset: pop.id, volume: 0.5 });
    this.hero.setLocalPosition(2.4, 0.9, 1.8);
    this.hero.setLocalScale(0.7, 0.9, 0.7);
    app.root.addChild(this.hero);

    addEventListener("keydown", (e) => this.keys.add(e.code));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    app.on("update", (dt: number) => this.update(dt));
  }

  private update(dt: number) {
    this.ms += dt * 1000;
    if (this.keys.has("ArrowRight")) this.hero.translate(dt * 3, 0, 0);
  }

  addScore(points: number) {
    this.score += points;
    this.words.element!.text = `Score ${this.score}`;
    this.hero.sound!.play("pop");
    return this.score;
  }
}
