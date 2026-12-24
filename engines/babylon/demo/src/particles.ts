import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import "@babylonjs/core/Particles/particleSystemComponent";
import type { Scene } from "@babylonjs/core/scene";

/** Sparkles where something happens, dust behind the marble and light in the gate. */
export class Particles {
  private readonly dot: DynamicTexture;
  private readonly burst: ParticleSystem;
  private readonly dust: ParticleSystem;

  constructor(
    private readonly scene: Scene,
    marble: AbstractMesh,
  ) {
    this.dot = this.soft();

    this.burst = new ParticleSystem("Sparkles", 400, scene);
    this.burst.particleTexture = this.dot;
    this.burst.emitter = Vector3.Zero();
    this.burst.manualEmitCount = 0;
    this.burst.minSize = 0.12;
    this.burst.maxSize = 0.34;
    this.burst.minLifeTime = 0.35;
    this.burst.maxLifeTime = 0.9;
    this.burst.minEmitPower = 2;
    this.burst.maxEmitPower = 6;
    this.burst.direction1 = new Vector3(-1, 0.4, -1);
    this.burst.direction2 = new Vector3(1, 1.6, 1);
    this.burst.gravity = new Vector3(0, -9, 0);
    this.burst.updateSpeed = 1 / 60;
    this.burst.start();

    this.dust = new ParticleSystem("Dust", 120, scene);
    this.dust.particleTexture = this.dot;
    this.dust.emitter = marble;
    this.dust.minEmitBox = new Vector3(-0.2, -0.4, -0.2);
    this.dust.maxEmitBox = new Vector3(0.2, -0.3, 0.2);
    this.dust.emitRate = 0;
    this.dust.minSize = 0.14;
    this.dust.maxSize = 0.4;
    this.dust.minLifeTime = 0.25;
    this.dust.maxLifeTime = 0.6;
    this.dust.color1 = new Color4(1, 0.97, 0.86, 0.5);
    this.dust.color2 = new Color4(1, 0.88, 0.76, 0.4);
    this.dust.colorDead = new Color4(1, 0.9, 0.8, 0);
    this.dust.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    this.dust.gravity = new Vector3(0, 1, 0);
    this.dust.minEmitPower = 0;
    this.dust.maxEmitPower = 0.4;
    this.dust.updateSpeed = 1 / 60;
    this.dust.start();
  }

  sparkle(at: Vector3, count: number, color: string): void {
    this.burst.emitter = at.clone();
    this.burst.color1 = Color4.FromHexString(`${color}ff`);
    this.burst.color2 = new Color4(1, 1, 1, 1);
    this.burst.colorDead = Color4.FromHexString(`${color}00`);
    this.burst.manualEmitCount = count;
  }

  /** `speed`: from 0 to 1. */
  roll(speed: number): void {
    this.dust.emitRate = speed > 0.35 ? speed * 60 : 0;
  }

  /** Light that rises in a ring, for as long as the course is there. */
  shine(at: AbstractMesh, radius: number): void {
    const light = new ParticleSystem("Light", 80, this.scene);
    light.particleTexture = this.dot;
    light.emitter = at;
    light.createCylinderEmitter(radius, 0.1, 0.2, 0);
    light.emitRate = 26;
    light.minSize = 0.08;
    light.maxSize = 0.24;
    light.minLifeTime = 0.6;
    light.maxLifeTime = 1.3;
    light.minEmitPower = 0;
    light.maxEmitPower = 0.2;
    light.gravity = new Vector3(0, 1.8, 0);
    light.color1 = new Color4(0.6, 1, 0.94, 0.9);
    light.color2 = new Color4(1, 0.95, 0.6, 0.9);
    light.colorDead = new Color4(1, 1, 1, 0);
    light.updateSpeed = 1 / 60;
    light.start();
  }

  private soft(): DynamicTexture {
    const dot = new DynamicTexture("Dot", 64, this.scene, false);
    const paint = dot.getContext() as CanvasRenderingContext2D;
    const round = paint.createRadialGradient(32, 32, 4, 32, 32, 31);
    round.addColorStop(0, "rgba(255,255,255,1)");
    round.addColorStop(0.45, "rgba(255,255,255,.85)");
    round.addColorStop(1, "rgba(255,255,255,0)");
    paint.fillStyle = round;
    paint.fillRect(0, 0, 64, 64);
    dot.hasAlpha = true;
    dot.update();
    return dot;
  }
}
