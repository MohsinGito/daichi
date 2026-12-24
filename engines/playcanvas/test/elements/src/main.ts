import { type EntityElement, whenReady } from "@playcanvas/web-components";
import { Entity, Script } from "playcanvas";

/** Goes right while the key is held, and pops what it touches. */
class Hero extends Script {
  static scriptName = "hero";

  speed = 3;
  ms = 0;
  popped = 0;
  private readonly keys = new Set<string>();
  private readonly bubbles: Entity[] = [];

  initialize() {
    addEventListener("keydown", (e) => this.keys.add(e.code));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    for (const x of [2, 4]) {
      const bubble = new Entity("bubble");
      bubble.addComponent("render", { type: "sphere", castShadows: false });
      bubble.setLocalPosition(x, 0.8, 1);
      bubble.setLocalScale(0.5, 0.5, 0.5);
      this.app.root.addChild(bubble);
      this.bubbles.push(bubble);
    }
  }

  reset() {
    this.popped = 0;
    this.entity.setLocalPosition(0, 0.8, 1);
    for (const bubble of this.bubbles) bubble.enabled = true;
  }

  pop(bubble = this.bubbles.find((b) => b.enabled)) {
    if (!bubble) return;
    bubble.enabled = false;
    this.popped += 1;
    this.entity.sound?.play("pop");
  }

  update(dt: number) {
    this.ms += dt * 1000;
    if (this.keys.has("ArrowRight")) this.entity.translate(this.speed * dt, 0, 0);
    const at = this.entity.getPosition();
    for (const bubble of this.bubbles)
      if (bubble.enabled && bubble.getPosition().distance(at) < 0.7) this.pop(bubble);
  }
}

const { entity } = await whenReady<EntityElement>('pc-entity[name="hero"]');
entity?.addComponent("script");
const hero = entity?.script?.create(Hero);

(globalThis as unknown as { game: object }).game = { hero };
