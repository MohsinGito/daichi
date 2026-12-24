import {
  type AppBase,
  BODYTYPE_KINEMATIC,
  Color,
  Entity,
  MeshInstance,
  Script,
  Vec2,
  Vec3,
} from "playcanvas";
import type { Assets } from "./assets";
import type { Cargo } from "./cargo";
import { hull, paint } from "./looks";
import { settings } from "./settings";
import type { Plan } from "./ships";

/** How high a deck is over the water, in m. */
export const DECK = 1.2;
/** How far away a ship comes from and goes to, in m. */
const AWAY = 46;

/** A ship: it backs in, rocks while it is loaded, and sails off with all of it. */
export class Ship extends Script {
  static scriptName = "ship";

  /** How far it leans to each side, in degrees. */
  rock = 1;
  name = "";
  state: "coming" | "moored" | "leaving" = "moored";
  private time = 0;
  private speed = 0;

  come() {
    this.state = "coming";
    this.entity.setPosition(0, 0, -AWAY);
    this.speed = AWAY;
  }

  /** Off it goes: what is aboard is part of it from now on. */
  leave(aboard: Cargo[]) {
    this.state = "leaving";
    this.speed = 0;
    for (const { entity } of aboard) {
      const [at, turned] = [entity.getPosition().clone(), entity.getRotation().clone()];
      entity.removeComponent("rigidbody");
      entity.reparent(this.entity);
      entity.setPosition(at);
      entity.setRotation(turned);
    }
  }

  get gone(): boolean {
    return this.state === "leaving" && this.entity.getPosition().z < -AWAY;
  }

  update(dt: number) {
    this.time += dt;
    const z = this.entity.getPosition().z;
    let to = z;
    if (this.state === "coming") {
      to = z + Math.max(1.5, -z * 2.6) * dt;
      if (to >= 0) {
        to = 0;
        this.state = "moored";
        this.app.fire("ship:moored", this);
      }
    } else if (this.state === "leaving") {
      this.speed = Math.min(16, this.speed + 7 * dt);
      to = z - this.speed * dt;
    }
    const lean = Math.sin(this.time * 1.1) * this.rock * settings.round.rock;
    this.entity.setPosition(0, 0, to);
    this.entity.setEulerAngles(0, 0, lean);
  }
}

export function makeShip(app: AppBase, assets: Assets, plan: Plan): Ship {
  const ship = new Entity("Ship");
  ship.addComponent("collision", {
    type: "box",
    halfExtents: new Vec3(plan.deck / 2, 0.15, 1.2),
    linearOffset: new Vec3(0, DECK - 0.15, 0),
  });
  ship.addComponent("rigidbody", {
    type: BODYTYPE_KINEMATIC,
    friction: settings.round.grip,
    restitution: 0,
  });

  const body = new Entity("Hull");
  body.addComponent("render", {
    meshInstances: [new MeshInstance(hull(app.graphicsDevice, 3.3, 1), paint(plan.colour))],
  });
  ship.addChild(body);
  const deck = new Entity("Deck");
  deck.addComponent("render", { type: "box", material: paint("#8a5a34") });
  deck.setLocalPosition(0, DECK - 0.12, 0);
  deck.setLocalScale(plan.deck, 0.24, 1.9);
  ship.addChild(deck);
  const stripe = new Entity("Stripe");
  stripe.addComponent("render", { type: "box", material: paint("#fff3dc") });
  stripe.setLocalPosition(0, 0.98, -1.4);
  stripe.setLocalScale(3.36, 0.12, 4.05);
  ship.addChild(stripe);

  const house = new Entity("Wheelhouse");
  house.addComponent("render", { type: "box", material: paint("#fff3dc") });
  house.setLocalPosition(0, 1.8, -2.6);
  house.setLocalScale(2.1, 1.6, 1.6);
  ship.addChild(house);
  const roof = new Entity("Wheelhouse roof");
  roof.addComponent("render", { type: "box", material: paint(plan.colour) });
  roof.setLocalPosition(0, 2.68, -2.6);
  roof.setLocalScale(2.5, 0.18, 2);
  ship.addChild(roof);
  for (const x of [-0.6, 0.6]) {
    const porthole = new Entity("Porthole");
    porthole.addComponent("render", { type: "cylinder", material: paint("#35506e", 0.9) });
    porthole.setLocalPosition(x, 2, -1.79);
    porthole.setLocalEulerAngles(90, 0, 0);
    porthole.setLocalScale(0.5, 0.06, 0.5);
    ship.addChild(porthole);
  }
  const funnel = new Entity("Funnel");
  funnel.addComponent("render", { type: "cylinder", material: paint("#3a4560") });
  funnel.setLocalPosition(0.55, 3.3, -3);
  funnel.setLocalScale(0.5, 1.2, 0.5);
  ship.addChild(funnel);

  const plate = new Entity("Name plate");
  plate.addComponent("screen", { screenSpace: false, resolution: new Vec2(400, 100) });
  plate.setLocalPosition(0, 0.48, 1.36);
  plate.setLocalEulerAngles(-18, 0, 0);
  plate.setLocalScale(0.006, 0.006, 0.006);
  ship.addChild(plate);
  const name = new Entity("Name");
  name.addComponent("element", {
    type: "text",
    text: plan.name,
    fontSize: 66,
    color: new Color(1, 0.96, 0.88),
    anchor: [0.5, 0.5, 0.5, 0.5],
    pivot: [0.5, 0.5],
  });
  if (name.element) name.element.font = assets.font as never;
  plate.addChild(name);

  ship.addComponent("script");
  const script = ship.script?.create(Ship, {
    properties: { rock: plan.rock, name: plan.name },
  }) as Ship;
  app.root.addChild(ship);
  return script;
}
