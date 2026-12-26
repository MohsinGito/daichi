// Every way Phaser code makes an object and sets its values. A line that makes one says which.
import Phaser from "phaser";
import { Hero } from "./hero";

const COIN_Y = 0x120;
const DEPTH = 5;

export class Level extends Phaser.Scene {
  coin!: Phaser.GameObjects.Image;

  plain() {
    this.add.image(100, 200, "hero", "idle"); // Image
    this.add.sprite(100, 200, `hero`, 3); // Sprite
    this.physics.add.sprite(-100, 200.5, 'hero'); // Sprite
    this.physics.add.image(100, 200, "hero"); // Image
    this.physics.add.staticImage(100, 200, "hero"); // Image
    this.matter.add.image(100, 200, "hero"); // Image
    this.add.text(10, 20, "Score", { fontSize: "32px", fontFamily: "Arial", color: "#fff" }); // Text
    this.add.bitmapText(10, 20, "arcade", "Score", 32); // BitmapText
    this.add.container(10, 20); // Container
    this.add.nineslice(10, 20, "panel", "blue", 300, 80, 8); // NineSlice
    this.add.tileSprite(0, 0, 800, 600, "sky", "day"); // TileSprite
    this.add.rectangle(10, 20, 64, 32, 0x5b8cff, 0.5); // Rectangle
    this.add.ellipse(10, 20, 64, 32, 0x5B8CFF); // Ellipse
    this.add.circle(10, 20, 30, 0xff0000, 1); // Arc
    this.add.arc(10, 20, 30, 0, 180, false, 0xff0000, 0.5); // Arc
    this.add.graphics(); // Graphics
    this.add.graphics({ x: 5, y: 6 }); // Graphics
    this.add.follower(this.path, 10, 20, "hero"); // Sprite
    this.add.hero(10, 20); // Sprite
  }

  made() {
    this.make.image({ x: 1, y: 2, key: "hero", frame: "idle", depth: 3, alpha: 0.5 }); // Image
    this.make.sprite({ "x": 1, y: 2, key: "hero", angle: 10, visible: false, flipX: true, flipY: false }); // Sprite
    this.make.text({ x: 1, y: 2, text: "Hello", style: { fontSize: "20px", color: "#fff" } }); // Text
    this.make.graphics({ x: 1, y: 2 }); // Graphics
  }

  classes(scene: Phaser.Scene) {
    new Phaser.GameObjects.Image(this, 10, 20, "hero", "idle"); // Image
    new Phaser.GameObjects.Star(this, 10, 20, 5, 10, 20); // Container
    new GameObjects.Rectangle(scene, 10, 20, 64, 32, 0x5b8cff); // Rectangle
    new Text(this, 10, 20, "Hi", { color: "#fff" }); // Text
    new BitmapText(this, 10, 20, "arcade", "Hi", 32); // BitmapText
    new Container(this, 10, 20); // Container
    new NineSlice(this, 10, 20, "panel", undefined, 300, 80); // NineSlice
    new TileSprite(this, 10, 20, 800, 600, "sky"); // TileSprite
    new Hero(this, 10, 20); // Sprite
    this.add.existing(new Sprite(this, 10, 20, "hero")); // Sprite
    const made = new Ellipse(this, 10, 20, 64, 32);
    this.add.existing(made); // Ellipse
    const hero = new Hero(this, 10, 20);
    this.add.existing(hero); // Sprite
  }

  chained() {
    this.add.image(100, 200, "hero").setScale(2).setOrigin(.5, 1).setAngle(45).setAlpha(0.5).setDepth(DEPTH); // Image
    this.add.image(100, 200, "hero").setScale(2, 3).setPosition(7).setVisible(false).setTint(0xFF00aa); // Image
    this.add.image(100, 200, "hero").setX(5).setY(6).setFlipX(true).setFlipY(false).setTexture("coin", "gold"); // Image
    this.add.image(100, 200, "hero").setFlip(true, false).setFrame("run").setOrigin(0); // Image
    this.add.text(10, 20, "Score").setText("Points").setFontSize(20).setFontFamily("Arial").setColor("#000"); // Text
    this.add.bitmapText(10, 20, "arcade", "Score").setFont("round").setText("Points").setFontSize(20); // BitmapText
    this.add.rectangle(10, 20, 64, 32).setFillStyle(0x112233, 0.5).setSize(100, 50); // Rectangle
    this.add.circle(10, 20, 30).setRadius(40).setFillStyle(0x112233); // Arc
    this.add.tileSprite(0, 0, 800, 600, "sky").setTilePosition(10, 20); // TileSprite
  }

  later(width: number) {
    const dino = this.add.image(100, 200, "hero"); // Image
    dino.x = 640;
    dino.setY(300).setScale(1.5);
    dino.alpha = 0.25;
    dino.angle = -10;
    this.coin = this.add.image(width / 2, COIN_Y, "coin"); // Image
    this.coin.setDepth(DEPTH + 1);
    this.coin.visible = true;
    this.coin.flipX = true;
    this.coin.tint = 0x00ff00;
    this.coin.scaleX = 2;
    this.coin.originY = 1;
    let label = this.add.text(10, 20, "Lives"); // Text
    label.text = `Lives`;
    label.depth = 4;
    const bar = this.add.rectangle(0, 0, 10, 10); // Rectangle
    bar.fillColor = 0x123456;
    bar.fillAlpha = 0.5;
    const sky = this.add.tileSprite(0, 0, 10, 10, "sky"); // TileSprite
    sky.tilePositionX = 3;
    sky.tilePositionY += 1;
    const ball = this.add.circle(0, 0, 10); // Arc
    ball.radius = 12;
    for (let i = 0; i < 3; i++) {
      this.add.image(100 + i * 50, COIN_Y, 'coin'); // Image
    }
    this.add.text(width / 2, 40, `Score ${width}`, { fontSize: "32px" }).setOrigin(0.5); // Text
  }
}
