import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { IBasePhysicsCollisionEvent } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsShapeType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import { settings } from "./settings";

export type Hit = IBasePhysicsCollisionEvent;

export const RADIUS = 0.5;
/** A jump still counts this long (s) after the marble left the ground, and this long before it lands. */
const LATE = 0.1;
const EARLY = 0.14;

/** What the player rolls. Havok moves it; the steering changes its speed. */
export class Marble {
  readonly mesh: Mesh;
  readonly body: PhysicsBody;
  /** Seconds since it last stood on something. */
  private air = 0;
  private wants = 0;
  /** How fast it fell a moment ago. */
  private fell = 0;

  constructor(
    private readonly scene: Scene,
    at: Vector3,
  ) {
    this.mesh = CreateSphere("Marble", { diameter: RADIUS * 2, segments: 24 }, scene);
    this.mesh.position.copyFrom(at);
    const glass = new StandardMaterial("Glass", scene);
    glass.diffuseTexture = this.swirl();
    glass.specularColor = new Color3(0.9, 0.9, 0.9);
    glass.specularPower = 90;
    glass.emissiveColor = new Color3(0.12, 0.08, 0.1);
    this.mesh.material = glass;
    const { body } = new PhysicsAggregate(
      this.mesh,
      PhysicsShapeType.SPHERE,
      { mass: 1, friction: 0.6, restitution: 0.15 },
      scene,
    );
    this.body = body;
  }

  get position(): Vector3 {
    return this.mesh.position;
  }

  get velocity(): Vector3 {
    return this.body.getLinearVelocity();
  }

  get grounded(): boolean {
    return this.air < LATE;
  }

  /** Puts it somewhere, lying still. */
  place(at: Vector3): void {
    this.mesh.position.copyFrom(at);
    this.body.disablePreStep = false;
    this.scene.onAfterPhysicsObservable.addOnce(() => {
      this.body.disablePreStep = true;
    });
    this.send(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
    this.fell = 0;
  }

  /** Gives it another speed at once. */
  send(velocity: Vector3): void {
    this.body.setLinearVelocity(velocity);
  }

  jump(): void {
    this.wants = EARLY;
  }

  /** One step of the physics: `steer` is right and ahead. Says how it left the ground or came back. */
  step(dt: number, steer: { x: number; z: number }): { jumped: boolean; landed: number } {
    const { push, topSpeed, grip, inAir, jump } = settings.marble;
    const now = this.velocity;
    const below = this.ground();
    const landed = below && this.air > 0.15 ? -this.fell : 0;
    this.air = below ? 0 : this.air + dt;
    this.wants = Math.max(0, this.wants - dt);
    this.fell = now.y;

    // Counted from what it lies on, so it rides along on a moving plank.
    const on = below ?? Vector3.ZeroReadOnly;
    let x = now.x - on.x;
    let z = now.z - on.z;
    const was = Math.hypot(x, z);
    const force = push * dt * (below ? 1 : inAir);
    x += steer.x * force;
    z += steer.z * force;
    if (below) {
      const slower = Math.max(0, 1 - grip * dt * (steer.x || steer.z ? 0.35 : 1));
      x *= slower;
      z *= slower;
    }
    const speed = Math.hypot(x, z);
    const most = Math.max(topSpeed, was);
    if (speed > most) {
      x *= most / speed;
      z *= most / speed;
    }

    const jumped = this.wants > 0 && this.air < LATE;
    if (jumped) {
      this.wants = 0;
      this.air = LATE;
    }
    this.send(new Vector3(x + on.x, jumped ? jump + Math.max(0, on.y) : now.y, z + on.z));
    if (below) this.body.setAngularVelocity(new Vector3(z / RADIUS, 0, -x / RADIUS));
    return { jumped, landed };
  }

  /** How fast what it lies on moves; nothing in the air. */
  private ground(): Vector3 | undefined {
    const from = this.mesh.position;
    const to = from.add(new Vector3(0, -RADIUS - 0.12, 0));
    const physics = this.scene.getPhysicsEngine() as PhysicsEngine;
    const { hasHit, body } = physics.raycast(from, to, { ignoreBody: this.body });
    return hasHit ? (body?.getLinearVelocity() ?? Vector3.Zero()) : undefined;
  }

  /** Stripes: one sees it roll. */
  private swirl(): DynamicTexture {
    const picture = new DynamicTexture("Swirl", { width: 512, height: 256 }, this.scene);
    const paint = picture.getContext();
    paint.fillStyle = "#ff5d5d";
    paint.fillRect(0, 0, 512, 256);
    for (const [color, at] of [
      ["#fff1dc", 0],
      ["#ffb03b", 86],
      ["#fff1dc", 256],
      ["#8b4fd8", 342],
    ] as const) {
      paint.fillStyle = color;
      paint.beginPath();
      for (let y = 0; y <= 256; y += 8) paint.lineTo(at + Math.sin(y / 40) * 34, y);
      for (let y = 256; y >= 0; y -= 8) paint.lineTo(at + 46 + Math.sin(y / 40 + 0.4) * 34, y);
      paint.fill();
    }
    picture.update();
    return picture;
  }
}
