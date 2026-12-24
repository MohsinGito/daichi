// Every way Phaser code loads, makes and uses a picture, a sound or a scene, and shows words.
import Phaser from "phaser";
import { Enemy } from "./enemy";
import { BaseLevel } from "./base-level";

const KEY = "Boot";
const SHADOW = "shadow";

export class Boot extends Phaser.Scene {
  constructor() {
    super(KEY);
  }

  preload() {
    this.load.image("hero", "hero.png");
    this.load.spritesheet("coin", "coin.png", { frameWidth: 16 });
    this.load.atlas("world", "world.png", "world.json");
    this.load.multiatlas("trees", "trees.json");
    this.load.aseprite("slime", "slime.png", "slime.json");
    this.load.svg("logo", "logo.svg");
    this.load.atlasXML("ui", "ui.png", "ui.xml");
    this.load.unityAtlas("fx", "fx.png", "fx.txt");
    this.load.bitmapFont("arcade", "arcade.png", "arcade.xml");
    this.load.texture("packed", "packed.pvr");
    for (const k of ["a", "b"]) this.load.image(`tile.${k}`, `${k}.png`);
    this.load.image({ key: "late", url: "late.png" });
    this.load.audio("jump", "jump.mp3");
    this.load.audioSprite("voices", "voices.json");
    this.load.json("levels", "levels.json");
    this.textures.addImage("photo", image);
    this.textures.addBase64("tiny", data);
    this.textures.addCanvas("drawn", canvas);
    this.textures.addSpriteSheet("sheet", image, {});
    this.textures.addAtlas("more", image, {});
    this.load.image(SHADOW, "shadow.png");
    this.add.graphics().fillRect(0, 0, 4, 4).generateTexture("dot", 4, 4);
  }

  create(kind: string) {
    this.add.image(0, 0, "hero");
    this.add.sprite(0, 0, `tile.${kind}`);
    this.add.nineslice(0, 0, "panel");
    this.add.particles(0, 0, "spark", { speed: 10 });
    this.add.plane(0, 0, "flag");
    this.add.tileSprite(0, 0, 8, 8, "sky");
    this.add.image(0, 0, kind);
    this.add.image(0, 0, SHADOW);
    this.physics.add.sprite(0, 0, "bat");
    this.make.image({ x: 0, y: 0, key: "made" });
    new Phaser.GameObjects.Image(this, 0, 0, "newed");
    this.add.image(0, 0, "hero").setTexture("hurt");
    this.sound.play("jump");
    this.sound.playMusic("theme");
    this.sound.add("wind");
    this.sound.play(kind);
    this.scene.start("Level", { from: "boot" });
    this.scene.launch("Hud");
    this.scene.switch("Shop");
    this.scene.run("Map");
    this.scene.get("Level").scene.restart();
    this.scene.stop("Hud");
    this.scene.pause("Hud");
    this.scene.resume("Hud");
    this.scene.wake("Hud");
    this.scene.sleep("Hud");
    this.scene.isActive("Hud");
    this.scene.bringToTop("Hud");
    this.scene.get(this);
    this.scene.start("Level" + kind);
  }

  words() {
    const title = this.add.text(10, 20, "Gem shop", { color: "#fff" });
    title.setText("Buy gems");
    title.text = "Sold out";
    setText("not on an object");
    this.add.bitmapText(10, 20, "arcade", "Welcome", 20);
    this.make.text({ x: 1, y: 2, text: "Close" });
    this.make.bitmapText({ x: 1, y: 2, font: "arcade", text: "Open" });
    new Phaser.GameObjects.Text(this, 0, 0, "Sale!");
    new BitmapText(this, 0, 0, "arcade", "Bye");
    this.add.text(0, 0, `${kind} gems`);
    this.add.text(0, 0, "42");
    this.add.rectangle(0, 0, 10, 10, 0xffd27a);
  }
}

export class Level extends Phaser.Scene {
  static readonly KEY = "Level";
  constructor() {
    super({ key: Level.KEY, active: false });
  }
}

export class Hud extends Phaser.Scene {
  constructor() {
    super("Hud");
  }
}

export class Shop extends BaseLevel {
  constructor() {
    super("Shop");
  }
}

export class Slime extends Enemy {
  constructor() {
    super("slime");
  }
}
