import { sound } from "@pixi/sound";
import { FancyButton } from "@pixi/ui";
import gsap from "gsap";
import { Container, Graphics, Sprite, Text, type Texture, TilingSprite } from "pixi.js";

sound.add("ding", "sounds/ding.wav");

/** A yard drawn by code alone, one thing for each way PixiJS code makes and places them. */
export class Yard extends Container {
  readonly hero: Hero;
  score = 0;
  private readonly words = new Text({
    text: "Score 0",
    style: { fill: "white", fontSize: 24 },
    x: 24,
    y: 20,
  });
  private readonly right = { down: false };

  constructor(ball: Texture) {
    super({ label: "Yard" });
    const wall = new TilingSprite({ label: "Wall", texture: ball, width: 640, height: 60 });
    wall.y = 270;
    wall.alpha = 0.2;
    const ground = new Graphics({ label: "Ground" }).rect(0, 300, 640, 60).fill(0x3c6e47);
    const sun = new Graphics({ label: "Sun", x: 560, y: 70 }).circle(0, 0, 34).fill(0xffd34d);
    this.addChild(wall, ground, sun, this.words);

    for (let i = 0; i < 3; i++) {
      const one = new Sprite(ball);
      one.label = "Ball";
      one.position.set(120 + i * 80, 230);
      this.addChild(one);
    }

    const kite = Sprite.from(ball);
    kite.label = "Kite";
    kite.anchor.set(0.5);
    kite.position.set(420, 120);
    kite.angle = 20;
    this.addChild(kite);

    const star = this.addChild(new Graphics().star(0, 0, 5, 26, 12).fill("white"));
    star.label = "Star";
    star.x = 250;
    star.y = 90;

    const button = new FancyButton({
      defaultView: new Graphics().roundRect(0, 0, 90, 40, 10).fill(0x8866ff),
      text: new Text({ text: "Ding", style: { fill: "white", fontSize: 18 } }),
    });
    button.label = "Button";
    button.position.set(24, 60);
    button.onPress.connect(() => this.ding());
    this.addChild(button);

    this.hero = this.addChild(new Hero(ball, 480, 280));
    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") this.right.down = true;
    });
    window.addEventListener("keyup", () => {
      this.right.down = false;
    });
  }

  update(ms: number): void {
    if (this.right.down) this.hero.x += ms * 0.1;
  }

  addScore(points: number): number {
    this.score += points;
    this.words.text = `Score ${this.score}`;
    return this.score;
  }

  /** A sound, and a jump that takes a while. */
  ding(): void {
    sound.play("ding");
    gsap.to(this.hero, { y: 200, duration: 0.3, yoyo: true, repeat: 1 });
  }
}

class Hero extends Sprite {
  constructor(texture: Texture, x: number, y: number) {
    super({ texture, label: "Hero", anchor: 0.5, scale: 1.5, tint: 0xff8866 });
    this.position.set(x, y);
  }
}
