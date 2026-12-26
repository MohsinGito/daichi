/** Short-lived things: dust, sparks, a beetle that turns over. Each goes its way and is gone. */
import { Container, Sprite, Text } from "pixi.js";
import { art, COLOR, letters } from "./art";

interface Flight {
  thing: Container;
  lasts: number;
  age: number;
  vx: number;
  vy: number;
  falls: number;
  turns: number;
  grows: number;
}

export class Sparks extends Container {
  private flights: Flight[] = [];

  constructor() {
    super({ label: "sparks" });
  }

  get still(): boolean {
    return !this.flights.length;
  }

  /** Lets `thing` fly off from where it is and fade. */
  fly(thing: Container, how: Partial<Flight> = {}): void {
    this.addChild(thing);
    this.flights.push({
      ...{ lasts: 0.5, vx: 0, vy: 0, falls: 0, turns: 0, grows: 0 },
      ...how,
      thing,
      age: 0,
    });
  }

  /** `count` soft dots that burst out, more to the sides than up. */
  burst(x: number, y: number, count: number, tint: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * (1.05 + (0.9 * (i + 0.5)) / count);
      const push = speed * (0.6 + 0.4 * ((i * 7) % 5) * 0.25);
      const dot = new Sprite({ texture: art.puff, x, y, anchor: 0.5, tint });
      dot.scale.set(0.35 + 0.12 * (i % 3));
      this.fly(dot, {
        vx: Math.cos(angle) * push,
        vy: Math.sin(angle) * push * 0.6,
        falls: 240,
        grows: 0.8,
      });
    }
  }

  say(text: string, x: number, y: number): void {
    const word = new Text({
      text,
      style: { ...letters, fontSize: 40, fill: COLOR.glow },
      x,
      y,
      anchor: 0.5,
    });
    this.fly(word, { vy: -110, lasts: 0.8 });
  }

  update(seconds: number): void {
    for (const f of this.flights) {
      f.age += seconds;
      f.vy += f.falls * seconds;
      f.thing.x += f.vx * seconds;
      f.thing.y += f.vy * seconds;
      f.thing.rotation += f.turns * seconds;
      f.thing.scale.set(f.thing.scale.x * (1 + f.grows * seconds));
      f.thing.alpha = Math.min(1, 2 * (1 - f.age / f.lasts));
      if (f.age >= f.lasts) f.thing.destroy();
    }
    this.flights = this.flights.filter((f) => f.age < f.lasts);
  }

  clear(): void {
    for (const { thing } of this.flights) thing.destroy();
    this.flights = [];
  }
}
