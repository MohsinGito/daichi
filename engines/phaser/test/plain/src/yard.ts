import Phaser from "phaser";

/** A yard drawn by code alone, one object for each way Phaser code makes things. */
export class Yard extends Phaser.Scene {
  hero!: Hero;
  score = 0;

  constructor() {
    super("yard");
  }

  preload() {
    this.load.image("ball", "assets/ball.png");
  }

  create() {
    this.add.rectangle(320, 330, 640, 60, 0x3c6e47).setName("Ground");
    this.add.text(24, 20, "Score 0", { fontSize: "24px", color: "#ffffff" }).setName("Score");
    this.add.circle(560, 70, 34, 0xffd34d).setName("Sun");
    for (let i = 0; i < 3; i++) this.add.image(120 + i * 80, 250, "ball").setName("Ball");
    this.make.sprite({ x: 420, y: 120, key: "ball", add: true }).setName("Kite");
    const star = new Phaser.GameObjects.Star(this, 250, 90, 5, 12, 26, 0xffffff);
    this.add.existing(star).setName("Star");
    this.hero = new Hero(this, 480, 280);
  }

  override update(_: number, ms: number) {
    const keys = this.input.keyboard?.createCursorKeys();
    if (keys?.right.isDown) this.hero.x += ms * 0.1;
  }

  addScore(points: number) {
    this.score += points;
    (this.children.getByName("Score") as Phaser.GameObjects.Text).setText(`Score ${this.score}`);
    return this.score;
  }
}

class Hero extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, "ball");
    this.setName("Hero").setScale(1.5).setTint(0xff8866);
    scene.add.existing(this);
  }
}
