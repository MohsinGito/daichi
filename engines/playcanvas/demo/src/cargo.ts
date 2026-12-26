import {
  type AppBase,
  BODYTYPE_DYNAMIC,
  BODYTYPE_KINEMATIC,
  Entity,
  Script,
  Vec3,
} from "playcanvas";
import type { Assets } from "./assets";
import { pictured } from "./looks";
import { settings } from "./settings";

/** What there is to load: how big (m), how heavy, and what a landing counts times. */
export const KINDS = {
  crate: { size: [1.1, 1.1, 1.1], mass: 1, worth: 1 },
  long: { size: [1.8, 0.6, 1.1], mass: 1.2, worth: 1 },
  tall: { size: [0.8, 1.2, 0.9], mass: 0.9, worth: 1.5 },
  safe: { size: [0.95, 0.95, 0.95], mass: 4, worth: 2 },
} satisfies Record<string, { size: [number, number, number]; mass: number; worth: number }>;

export type Kind = keyof typeof KINDS;

/** It rests when it was this slow (m/s) for this long (s). */
const SLOW = 0.4;
const RESTS = 0.22;

/** One piece of cargo: it hangs on the crane, falls, and then lies on the ship. */
export class Cargo extends Script {
  static scriptName = "cargo";

  kind: Kind = "crate";
  state: "hanging" | "falling" | "loaded" = "hanging";
  private touched = false;
  private slowFor = 0;
  /** 1 right after a bump, then less: how much it is squashed. */
  private squash = 0;

  initialize() {
    this.entity.collision?.on("collisionstart", () => this.touch());
  }

  get height(): number {
    return KINDS[this.kind].size[1];
  }

  /** The crane lets go: it falls, and keeps some of its swing. */
  drop(sideways: number) {
    const { rigidbody } = this.entity;
    if (!rigidbody) return;
    this.state = "falling";
    rigidbody.type = BODYTYPE_DYNAMIC;
    rigidbody.linearVelocity = new Vec3(sideways * settings.crane.carry, 0, 0);
  }

  /** Lies where it is, as if it had been there for long. */
  rest() {
    if (this.entity.rigidbody) this.entity.rigidbody.type = BODYTYPE_DYNAMIC;
    this.state = "loaded";
    this.touched = true;
  }

  update(dt: number) {
    this.squash = Math.max(0, this.squash - dt * 5);
    const thin = 0.16 * Math.sin(this.squash * Math.PI);
    const [x, y, z] = KINDS[this.kind].size;
    const box = this.entity.children[0];
    box?.setLocalScale(x * (1 + thin * 0.6), y * (1 - thin), z * (1 + thin * 0.6));

    const { rigidbody } = this.entity;
    if (this.state !== "falling" || !this.touched || !rigidbody) return;
    this.slowFor = rigidbody.linearVelocity.length() < SLOW ? this.slowFor + dt : 0;
    if (this.slowFor < RESTS) return;
    this.state = "loaded";
    this.app.fire("cargo:landed", this);
  }

  private touch() {
    if (this.touched || this.state !== "falling") return;
    this.touched = true;
    this.squash = 1;
    this.app.fire("cargo:touched", this);
  }
}

/** A new piece of cargo, not yet hanging anywhere. */
export function makeCargo(app: AppBase, assets: Assets, kind: Kind): Cargo {
  const { size, mass } = KINDS[kind];
  const cargo = new Entity("Cargo");
  cargo.addComponent("collision", {
    type: "box",
    halfExtents: new Vec3(size[0] / 2, size[1] / 2, size[2] / 2),
  });
  cargo.addComponent("rigidbody", {
    type: BODYTYPE_KINEMATIC,
    mass,
    friction: settings.round.grip,
    restitution: 0,
    // It only falls and tips to the sides: never towards you.
    linearFactor: new Vec3(1, 1, 0),
    angularFactor: new Vec3(0, 0, 1),
    angularDamping: 0.3,
  });
  const box = new Entity("Box");
  box.addComponent("render", { type: "box", material: pictured(assets.picture[kind]) });
  cargo.addChild(box);
  cargo.addComponent("script");
  const script = cargo.script?.create(Cargo, { properties: { kind } }) as Cargo;
  app.root.addChild(cargo);
  return script;
}
