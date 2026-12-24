import { type AppBase, Entity, math, Script } from "playcanvas";
import type { Cargo } from "./cargo";
import { paint } from "./looks";
import { settings } from "./settings";

/** How far above the highest cargo the hook hangs, in m. */
const ABOVE = 2.5;

/** The crane: its arm goes up with the tower, and what hangs on its rope swings. */
export class Crane extends Script {
  static scriptName = "crane";

  /** What hangs on the rope now. */
  cargo: Cargo | null = null;
  /** How high the highest cargo aboard is, in m. */
  over = 1.2;
  /** How much faster than usual it swings. */
  hurry = 1;
  private arm: Entity | null = null;
  private rope: Entity | null = null;
  /** Where in its swing it is: a whole one is 1. */
  private swing = 0;

  initialize() {
    this.arm = this.entity.findByName("Arm") as Entity;
    this.rope = this.entity.findByName("Rope") as Entity;
  }

  /** The angle of the rope, and how fast what hangs on it goes to the right (m/s). */
  private get way() {
    const { wide, seconds } = settings.crane.swing;
    const [at, reach] = [this.swing * 2 * Math.PI, wide * math.DEG_TO_RAD];
    const angle = Math.sin(at) * reach;
    const turning = (Math.cos(at) * reach * 2 * Math.PI * this.hurry) / seconds;
    return { angle, speed: turning * settings.crane.rope * Math.cos(angle) };
  }

  /** Starts over at the left end of a swing, with the arm where it belongs. */
  reset(over: number) {
    this.over = over;
    this.swing = 0.75;
    this.arm?.setLocalPosition(0, this.height, 0);
    this.hang();
  }

  /** Hangs something on the rope. */
  take(cargo: Cargo) {
    this.cargo = cargo;
    this.hang();
  }

  /** Lets go of what hangs there. */
  drop(): Cargo | null {
    const { cargo } = this;
    this.cargo = null;
    cargo?.drop(this.way.speed);
    return cargo;
  }

  update(dt: number) {
    this.swing = (this.swing + (dt * this.hurry) / settings.crane.swing.seconds) % 1;
    const { arm } = this;
    if (arm) {
      const { y } = arm.getLocalPosition();
      arm.setLocalPosition(0, math.lerp(y, this.height, Math.min(1, dt * 2.5)), 0);
    }
    this.hang();
  }

  private get height(): number {
    return this.over + ABOVE + settings.crane.rope;
  }

  private hang() {
    const { rope, arm, cargo } = this;
    if (!rope || !arm) return;
    const { angle } = this.way;
    const long = settings.crane.rope;
    rope.setLocalEulerAngles(0, 0, angle * math.RAD_TO_DEG);
    rope.children[0]?.setLocalScale(0.05, long, 0.05);
    rope.children[0]?.setLocalPosition(0, -long / 2, 0);
    rope.children[1]?.setLocalPosition(0, -long, 0);
    if (!cargo) return;
    const { x, y } = rope.getPosition();
    const down = long + 0.12 + cargo.height / 2;
    cargo.entity.setPosition(x + Math.sin(angle) * down, y - Math.cos(angle) * down, 0);
    cargo.entity.setEulerAngles(0, 0, angle * math.RAD_TO_DEG * 0.35);
  }
}

export function makeCrane(app: AppBase): Crane {
  const crane = new Entity("Crane");
  const yellow = paint("#f4a72c");
  const dark = paint("#3a4560");

  const mast = new Entity("Mast");
  mast.addComponent("render", { type: "box", material: yellow });
  mast.setLocalPosition(-5.6, 12, -1.2);
  mast.setLocalScale(0.7, 24, 0.7);
  crane.addChild(mast);
  for (let i = 0; i < 12; i++) {
    const band = new Entity("Band");
    band.addComponent("render", { type: "box", material: dark });
    band.setLocalPosition(-5.6, 1.5 + i * 2, -1.2);
    band.setLocalScale(0.74, 0.22, 0.74);
    crane.addChild(band);
  }

  const arm = new Entity("Arm");
  crane.addChild(arm);
  const beam = new Entity("Beam");
  beam.addComponent("render", { type: "box", material: yellow });
  beam.setLocalPosition(-1.4, 0.3, -1.2);
  beam.setLocalScale(12, 0.42, 0.5);
  arm.addChild(beam);
  const cabin = new Entity("Crane cabin");
  cabin.addComponent("render", { type: "box", material: paint("#ffe9c9") });
  cabin.setLocalPosition(-5.6, -0.7, -0.5);
  cabin.setLocalScale(1.1, 1.2, 1.1);
  arm.addChild(cabin);
  const pane = new Entity("Crane window");
  pane.addComponent("render", { type: "box", material: paint("#35506e", 0.9) });
  pane.setLocalPosition(-5.45, -0.6, -0.42);
  pane.setLocalScale(0.95, 0.6, 1.02);
  arm.addChild(pane);
  const weight = new Entity("Counterweight");
  weight.addComponent("render", { type: "box", material: dark });
  weight.setLocalPosition(-7.2, -0.1, -1.2);
  weight.setLocalScale(1, 1.1, 0.9);
  arm.addChild(weight);
  const trolley = new Entity("Trolley");
  trolley.addComponent("render", { type: "box", material: dark });
  trolley.setLocalPosition(0, 0, -0.6);
  trolley.setLocalScale(0.7, 0.24, 1.7);
  arm.addChild(trolley);

  const rope = new Entity("Rope");
  arm.addChild(rope);
  const line = new Entity("Line");
  line.addComponent("render", { type: "cylinder", material: dark });
  rope.addChild(line);
  const hook = new Entity("Hook");
  hook.addComponent("render", { type: "sphere", material: paint("#d9534a", 0.6) });
  hook.setLocalScale(0.3, 0.3, 0.3);
  rope.addChild(hook);

  crane.addComponent("script");
  const script = crane.script?.create(Crane) as Crane;
  app.root.addChild(crane);
  return script;
}
