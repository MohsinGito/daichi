import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreatePolyhedron } from "@babylonjs/core/Meshes/Builders/polyhedronBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import {
  PhysicsMotionType,
  PhysicsShapeType,
} from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsAggregate } from "@babylonjs/core/Physics/v2/physicsAggregate";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import "@babylonjs/core/Physics/joinedPhysicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { Bumble } from "./bumble";
import type { Input } from "./input";
import { Looks, wider } from "./looks";
import { Marble, RADIUS } from "./marble";
import { Particles } from "./particles";
import { settings } from "./settings";
import type { Sounds } from "./sounds";

/** A course as it is written down, in `courses/`. */
export interface Plan {
  id: string;
  name: string;
  /** Seconds that earn the star for a quick roll. */
  par: number;
  /** Puts its things in place. The marble starts at 0, 0, 0. */
  build(course: Course): void;
}

/** Where a course starts, when not at its beginning. */
export interface Start {
  /** The flag it starts at; 1 is the first. */
  flag?: number;
  /** Gems taken already. */
  gems?: number;
  seconds?: number;
}

/** Gems taken this soon (s) after each other sound higher and higher. */
const CHAIN = 2.5;
/** Steps of the physics in a second. */
const STEPS = 120;

/** One course being played: its scene and all that moves in it. */
export class Course {
  readonly scene: Scene;
  readonly looks: Looks;
  readonly marble: Marble;
  /** The ones nobody took yet. */
  readonly gems: InstancedMesh[] = [];
  total = 0;
  seconds: number;
  falls = 0;
  /** The world waits for the player's first push. */
  rolling = false;
  done = false;
  /** Something a screen may want to say. */
  onNews: (news: "flag" | "fell" | "done") => void = () => {};

  private readonly camera: ArcRotateCamera;
  private readonly particles: Particles;
  private readonly gem: Mesh;
  private readonly moving: ((seconds: number) => void)[] = [];
  private readonly pads: { mesh: Mesh; power: number }[] = [];
  private readonly flags: { at: Vector3; cloth: Mesh; up: boolean }[] = [];
  private readonly bumbles: Bumble[] = [];
  private gate: Mesh | undefined;
  /** Where the marble comes back after a fall. */
  private home = new Vector3(0, RADIUS, 0);
  private lowest = 0;
  /** Seconds that everything has been moving. */
  private world = 0;
  private chain = 0;
  private sinceGem = CHAIN;
  private readonly looksAt: Vector3;

  constructor(
    engine: AbstractEngine,
    havok: HavokPhysicsWithBindings,
    readonly plan: Plan,
    private readonly input: Input,
    private readonly sounds: Sounds,
    start: Start = {},
  ) {
    const scene = new Scene(engine);
    this.scene = scene;
    scene.skipPointerMovePicking = true;
    scene.enablePhysics(new Vector3(0, -settings.world.gravity, 0), new HavokPlugin(true, havok));
    scene.getPhysicsEngine()?.setSubTimeStep(1000 / STEPS);

    this.camera = new ArcRotateCamera("Camera", -Math.PI / 2, 0.95, 13, Vector3.Zero(), scene);
    this.camera.minZ = 0.5;
    this.camera.maxZ = 160;
    this.looks = new Looks(scene);
    this.gem = this.firstGem();
    this.marble = new Marble(scene, this.home);
    this.looks.shade(this.marble.mesh);
    this.particles = new Particles(scene, this.marble.mesh);
    plan.build(this);
    if (this.bumbles.length > 0) void Bumble.dress(scene, this.bumbles, this.looks);
    if (this.gate) this.particles.shine(this.gate, 1.3);

    this.total = this.gems.length;
    this.seconds = start.seconds ?? 0;
    for (const gem of this.gems.splice(0, start.gems ?? 0)) gem.dispose();
    for (const flag of this.flags.slice(0, start.flag ?? 0)) this.raise(flag);
    if (start.flag) this.marble.place(this.home);
    this.looksAt = this.marble.position.clone();
    scene.onBeforePhysicsObservable.add(() => this.step(1 / STEPS));
    this.follow(0);
  }

  get taken(): number {
    return this.total - this.gems.length;
  }

  // --- what a plan puts in it ------------------------------------------------------------------------

  /** Ground to roll on, with grass on top. */
  island(...tops: Mesh[]): void {
    for (const top of tops) {
      this.solid(top, 0.9);
      this.looks.island(top);
    }
  }

  /** A bridge or a slope of wood. */
  plank(...planks: Mesh[]): void {
    for (const plank of planks) {
      this.solid(plank, 0.8);
      plank.material = this.looks.wood;
      this.looks.shade(plank);
    }
  }

  /** A plank that goes from where it is to `to` and back in `seconds`. `ahead`: a part of that way. */
  ferry(plank: Mesh, to: Vector3, seconds: number, ahead = 0): void {
    this.plank(plank);
    const body = this.carried(plank);
    const from = plank.position.clone();
    const way = to.subtract(from);
    const turn = Quaternion.FromEulerVector(plank.rotation);
    const at = (time: number) =>
      from.add(way.scale(0.5 - 0.5 * Math.cos((time / seconds + ahead) * Math.PI * 2)));
    plank.position = at(0);
    this.moving.push((time) => body.setTargetTransform(at(time), turn));
  }

  /** An arm that turns round its middle, `turns` times a second, and sweeps the marble along. */
  mill(arm: Mesh, turns: number): void {
    this.solid(arm, 0.2);
    arm.material = this.looks.red;
    this.looks.shade(arm);
    const body = this.carried(arm);
    const at = arm.position.clone();
    const from = arm.rotation.y;
    this.moving.push((time) => {
      const angle = from + time * turns * Math.PI * 2;
      body.setTargetTransform(at, Quaternion.RotationYawPitchRoll(angle, 0, 0));
    });
  }

  /** Throws the marble up, with this speed. */
  pad(mesh: Mesh, power: number): void {
    mesh.material = this.looks.gold;
    mesh.receiveShadows = true;
    this.looks.glow.addIncludedOnlyMesh(mesh);
    this.pads.push({ mesh, power });
  }

  /** The marble comes back here after a fall, once it passed the pole. */
  flag(pole: Mesh): void {
    pole.material = this.looks.wood;
    const cloth = CreatePlane(
      "Cloth",
      { width: 0.9, height: 0.55, sideOrientation: 2 },
      this.scene,
    );
    cloth.parent = pole;
    cloth.position.set(0.47, 0.3, 0);
    cloth.material = this.looks.red;
    this.looks.shade(pole, cloth);
    const { x, y, z } = pole.position;
    const foot = y - pole.getBoundingInfo().boundingBox.extendSize.y;
    this.flags.push({ at: new Vector3(x - 1, foot + RADIUS, z), cloth, up: false });
  }

  /** A beetle that walks from where `node` is to `to` and back; `seconds` one way. */
  bumble(node: TransformNode, to: Vector3, seconds: number): void {
    this.bumbles.push(new Bumble(node, to, seconds));
  }

  /** Each `[x, y, z]`, `y` being the ground under it. */
  scatter(gems: [x: number, y: number, z: number][]): void {
    for (const [x, y, z] of gems) {
      const gem = this.gem.createInstance("Gem");
      gem.position.set(x, y + 0.75, z);
      gem.rotation.y = this.gems.length;
      this.looks.shade(gem);
      this.gems.push(gem);
    }
  }

  /** The end of the course. */
  finish(gate: Mesh): void {
    this.gate = gate;
    gate.material = this.looks.gold;
    this.looks.shade(gate);
    this.looks.glow.addIncludedOnlyMesh(gate);
    const light = new StandardMaterial("Light", this.scene);
    light.emissiveColor = new Color3(0.35, 0.85, 0.8);
    light.disableLighting = true;
    light.alpha = 0.45;
    light.backFaceCulling = false;
    const inside = CreateDisc("Way out", { radius: 1.35, tessellation: 40 }, this.scene);
    inside.parent = gate;
    inside.rotation.x = Math.PI / 2;
    inside.material = light;
  }

  /** Nothing moves it. */
  private solid(mesh: Mesh, friction: number): void {
    // Its size counts in the shape too.
    mesh.computeWorldMatrix(true);
    this.lowest = Math.min(this.lowest, mesh.position.y);
    new PhysicsAggregate(mesh, PhysicsShapeType.CONVEX_HULL, { mass: 0, friction }, this.scene);
  }

  /** One that goes where it is told, and takes along what lies on it. */
  private carried(mesh: Mesh): PhysicsBody {
    const { physicsBody } = mesh;
    if (!physicsBody) throw new Error(`${mesh.name} has no body`);
    physicsBody.setMotionType(PhysicsMotionType.ANIMATED);
    return physicsBody;
  }

  private firstGem(): Mesh {
    const gem = CreatePolyhedron("Gem", { type: 1, size: 0.3 }, this.scene);
    gem.scaling.y = 1.25;
    const teal = new StandardMaterial("Teal", this.scene);
    teal.diffuseColor = new Color3(0.2, 0.86, 0.78);
    teal.emissiveColor = new Color3(0.05, 0.42, 0.4);
    teal.specularPower = 30;
    gem.material = teal;
    gem.isVisible = false;
    this.looks.glow.addIncludedOnlyMesh(gem);
    return gem;
  }

  // --- playing ---------------------------------------------------------------------------------------

  /** One step of the physics. */
  private step(dt: number): void {
    const { marble, input } = this;
    const steer = this.done ? { x: 0, z: 0 } : input.steer;
    const jump = input.take("jump");
    if (!this.rolling) {
      if (!steer.x && !steer.z && !jump) return;
      this.rolling = true;
    }
    this.seconds += this.done ? 0 : dt;
    this.sinceGem += dt;
    this.world += dt;
    for (const move of this.moving) move(this.world);
    if (this.done) {
      this.enter(dt);
      return;
    }

    if (jump) marble.jump();
    const { jumped, landed } = marble.step(dt, steer);
    if (jumped) this.sounds.play("jump");
    if (landed > 4) this.sounds.play("land", { volume: Math.min(1, landed / 14) });
    const at = marble.position;

    for (const { mesh, power } of this.pads)
      if (marble.grounded && near(at, mesh.position, 0.95, 0.8)) {
        const { x, z } = marble.velocity;
        marble.send(new Vector3(x, power, z));
        this.sounds.play("bounce");
        this.particles.sparkle(at, 14, "#ffc93f");
      }
    for (const bumble of this.bumbles) {
      const { throws, hop } = bumble.step(dt, { at, falls: marble.velocity.y < -1 });
      if (!throws && !hop) continue;
      this.sounds.play(hop ? "bounce" : "bonk");
      this.particles.sparkle(at, 16, hop ? "#ffd36b" : "#ff7a45");
      const { x, z } = marble.velocity;
      marble.send(throws ?? new Vector3(x, settings.marble.jump, z));
    }
    for (const flag of this.flags)
      if (!flag.up && Math.hypot(at.x - flag.at.x, at.z - flag.at.z) < 2.4) {
        this.raise(flag);
        this.sounds.play("flag");
        this.onNews("flag");
      }
    for (const gem of [...this.gems])
      if (Vector3.Distance(at, gem.position) < RADIUS + settings.gems.reach) this.take(gem);
    if (at.y < this.lowest - 7) this.fall();
    if (this.gate && Vector3.Distance(at, this.gate.position) < 1.5) this.arrive();
  }

  /** Takes a gem, as the marble does when it touches one. */
  take(gem: InstancedMesh): void {
    this.gems.splice(this.gems.indexOf(gem), 1);
    this.chain = this.sinceGem < CHAIN ? this.chain + 1 : 0;
    this.sinceGem = 0;
    this.sounds.play("gem", { pitch: 2 ** (Math.min(this.chain, 12) / 12) });
    this.particles.sparkle(gem.position, settings.gems.sparkles, "#3fe0d0");
    gem.dispose();
  }

  /** Back to the last flag. The clock runs on. */
  fall(): void {
    this.falls++;
    this.sounds.play("fall");
    this.marble.place(this.home);
    this.onNews("fell");
  }

  arrive(): void {
    if (this.done) return;
    this.done = true;
    this.sounds.play("win");
    this.sounds.roll(0);
    if (this.gate) this.particles.sparkle(this.gate.position, 120, "#ffc93f");
    this.onNews("done");
  }

  /** The gate draws the marble in. */
  private enter(dt: number): void {
    const { mesh } = this.marble;
    if (this.gate) this.marble.send(this.gate.position.subtract(mesh.position).scaleInPlace(5));
    mesh.scaling.scaleInPlace(Math.max(0, 1 - 3 * dt));
  }

  private raise(flag: Course["flags"][number]): void {
    flag.up = true;
    flag.cloth.material = this.looks.gold;
    this.home = flag.at;
  }

  /** Once for each picture: what only shows. */
  update(dt: number): void {
    const { marble, looks } = this;
    if (this.rolling) {
      for (const gem of this.gems) gem.rotation.y += settings.gems.spin * dt;
      const { x, z } = marble.velocity;
      const speed = marble.grounded && !this.done ? Math.hypot(x, z) / settings.marble.topSpeed : 0;
      this.sounds.roll(Math.min(1, speed));
      this.particles.roll(Math.min(1, speed));
    }
    this.follow(dt);
    looks.follow(this.looksAt);
  }

  /** The camera goes after the marble. `dt` 0: it is there at once. */
  private follow(dt: number): void {
    const { radius, tilt, follow, ahead } = settings.camera;
    const { position, velocity } = this.marble;
    const to = position.add(new Vector3(velocity.x, 0, velocity.z).scaleInPlace(ahead));
    Vector3.LerpToRef(this.looksAt, to, dt ? 1 - Math.exp(-follow * dt) : 1, this.looksAt);
    this.camera.beta = tilt;
    this.camera.radius = radius * wider(this.camera);
    this.camera.setTarget(this.looksAt.add(new Vector3(0, 0, 1.5)), false, false, true);
  }

  /** Shows the whole course from the side, slowly passing by: behind the title. */
  passBy(seconds: number): void {
    const { camera } = this;
    // It stands for a second, and sets off slowly.
    const on = Math.max(0, seconds - 1);
    const at = (on * on) / (on + 2);
    const far = Math.sin(at / 9) * 6;
    camera.alpha = -Math.PI / 2 - 0.5 + Math.sin(at / 11) * 0.18;
    camera.beta = 1.1;
    camera.radius = 21 * wider(camera);
    camera.setTarget(new Vector3(3, 0.5, 15 + far), false, false, true);
    this.looks.follow(new Vector3(3, 0, 14 + far));
    for (const gem of this.gems) gem.rotation.y = at * settings.gems.spin;
  }

  /** Whether the marble lies still and the world waits for the player. */
  get still(): boolean {
    return !this.rolling && this.marble.velocity.length() < 0.01 && this.scene.isReady();
  }

  dispose(): void {
    this.sounds.roll(0);
    this.scene.dispose();
  }
}

/** Whether `at` is over a flat thing at `on`. */
const near = (at: Vector3, on: Vector3, wide: number, high: number) =>
  Math.hypot(at.x - on.x, at.z - on.z) < wide && Math.abs(at.y - on.y) < high;
