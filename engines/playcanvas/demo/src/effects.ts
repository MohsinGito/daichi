import {
  type AppBase,
  BLEND_ADDITIVE,
  BLEND_NORMAL,
  Curve,
  CurveSet,
  EMITTERSHAPE_BOX,
  EMITTERSHAPE_SPHERE,
  Entity,
  type Texture,
  Vec3,
} from "playcanvas";
import type { Assets } from "./assets";

const between = (...curves: number[][]) => new CurveSet(curves);

/** Dust where cargo lands, sparks for a perfect landing, water where it falls in. */
export function makeEffects(app: AppBase, assets: Assets) {
  const dust = new Entity("Dust");
  dust.addComponent("particlesystem", {
    numParticles: 26,
    lifetime: 0.6,
    rate: 0,
    loop: false,
    autoPlay: false,
    emitterShape: EMITTERSHAPE_BOX,
    emitterExtents: new Vec3(1.1, 0.05, 0.6),
    colorMap: assets.picture.puff.resource as Texture,
    blendType: BLEND_NORMAL,
    colorGraph: between([0, 1], [0, 0.93], [0, 0.82]),
    alphaGraph: new Curve([0, 0.65, 1, 0]),
    scaleGraph: new Curve([0, 0.12, 1, 0.42]),
    velocityGraph: between([0, -1.7, 1, 0], [0, 0.2, 1, 0.5], [0, 0]),
    velocityGraph2: between([0, 1.7, 1, 0], [0, 0.7, 1, 0.5], [0, 0.6]),
  });
  app.root.addChild(dust);

  const sparks = new Entity("Sparks");
  sparks.addComponent("particlesystem", {
    numParticles: 34,
    lifetime: 0.85,
    rate: 0,
    loop: false,
    autoPlay: false,
    emitterShape: EMITTERSHAPE_BOX,
    emitterExtents: new Vec3(1.2, 0.1, 0.8),
    colorMap: assets.picture.spark.resource as Texture,
    blendType: BLEND_ADDITIVE,
    colorGraph: between([0, 1], [0, 0.85], [0, 0.4]),
    alphaGraph: new Curve([0, 1, 0.6, 1, 1, 0]),
    scaleGraph: new Curve([0, 0.28, 1, 0.05]),
    velocityGraph: between([0, -2.4, 1, -0.6], [0, 1.4, 1, -0.6], [0, -0.4]),
    velocityGraph2: between([0, 2.4, 1, 0.6], [0, 4.2, 1, -0.6], [0, 0.8]),
    rotationSpeedGraph: new Curve([0, 180]),
  });
  app.root.addChild(sparks);

  const splash = new Entity("Splash");
  splash.addComponent("particlesystem", {
    numParticles: 48,
    lifetime: 0.95,
    rate: 0,
    loop: false,
    autoPlay: false,
    emitterShape: EMITTERSHAPE_SPHERE,
    emitterRadius: 0.4,
    colorMap: assets.picture.puff.resource as Texture,
    blendType: BLEND_NORMAL,
    colorGraph: between([0, 0.86], [0, 0.97], [0, 1]),
    alphaGraph: new Curve([0, 0.95, 0.7, 0.8, 1, 0]),
    scaleGraph: new Curve([0, 0.2, 1, 0.1]),
    velocityGraph: between([0, -1.8], [0, 4.4, 1, -5], [0, -0.6]),
    velocityGraph2: between([0, 1.8], [0, 7.4, 1, -5], [0, 1.2]),
  });
  app.root.addChild(splash);

  const play = (effect: Entity, x: number, y: number) => {
    effect.setPosition(x, y, 0.4);
    effect.particlesystem?.reset();
    effect.particlesystem?.play();
  };
  return {
    dust: (x: number, y: number) => play(dust, x, y),
    sparks: (x: number, y: number) => play(sparks, x, y),
    splash: (x: number) => play(splash, x, 0.1),
  };
}

export type Effects = ReturnType<typeof makeEffects>;
