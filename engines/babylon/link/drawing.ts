/**
 * Which engine and scenes the game's picture is drawn with. Babylon.js keeps a list of every engine
 * in the page, and an engine one of its scenes, so nothing is asked of the game: engines made late,
 * twice or thrown away are followed, and any number of scenes drawn over each other.
 */
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { Scene } from "@babylonjs/core/scene";
import { eachEngine, eachIn } from "./library";

export interface Drawing {
  engine: AbstractEngine;
  /** What its last frame showed, from the back to the front. */
  scenes: Scene[];
  /** The draw calls of that frame. */
  draws: number;
}

let drawing: Drawing | undefined;
const inPage = (engine: AbstractEngine) =>
  !engine.isDisposed && engine.getRenderingCanvas()?.isConnected === true;

/** Babylon only ever adds to its count of draw calls: how many came since this was asked last. */
let counted = 0;
function drawsSince({ _drawCalls: calls }: AbstractEngine): number {
  const all = calls?.current ?? 0;
  const since = all - counted;
  counted = all;
  return Math.max(0, since);
}

/** The game's picture now. */
export const now = (): Drawing | undefined =>
  drawing && { ...drawing, scenes: drawing.scenes.filter((s) => !s.isDisposed) };

/**
 * `onScene` runs for each scene while it is made, before anything is in it. `onEngine` runs after
 * the first frame of each engine the game goes on with: from then on, `now()` is its picture.
 */
export function followDrawing(onScene: (scene: Scene) => void, onEngine: () => void): void {
  /** A frame is on its way: a game draws all its scenes in one go. */
  let within = false;

  const drew = (scene: Scene) => {
    const engine = scene.getEngine();
    const isNew = engine !== drawing?.engine;
    // A second engine beside the first draws a map or a preview.
    if (isNew && (!inPage(engine) || (drawing && inPage(drawing.engine)))) return;
    if (isNew || !within || !drawing) {
      drawing = { engine, scenes: [], draws: 0 };
      within = true;
      queueMicrotask(() => {
        within = false;
      });
    }
    if (!drawing.scenes.includes(scene)) drawing.scenes.push(scene);
    drawing.draws += drawsSince(engine);
    if (isNew) queueMicrotask(onEngine);
  };

  const follow = (scene: Scene) => {
    const { render } = scene;
    scene.render = function (...how) {
      render.apply(this, how);
      drew(this);
    };
    onScene(scene);
  };
  eachEngine((engine) => {
    const { scenes } = engine;
    eachIn(scenes, follow);
    // The engine for WebGPU starts another list while it is made.
    queueMicrotask(() => {
      if (engine.scenes !== scenes) eachIn(engine.scenes, follow);
    });
  });
}

/** Draws the same moment again: no time passes, and nothing the game does each frame runs. */
export function drawAgain({ engine, scenes }: Drawing): void {
  engine.beginFrame();
  for (const scene of scenes) drawStill(scene);
  engine.endFrame();
  // They belong to no frame of the game.
  drawsSince(engine);
}

function drawStill(scene: Scene): void {
  // Where a game hangs what it does in every frame.
  const calls = [
    scene.onBeforeAnimationsObservable,
    scene.onBeforeRenderObservable,
    scene.onAfterRenderObservable,
  ];
  for (const call of calls) call.notifyObservers = () => true;
  // Their time comes from the last real frame.
  for (const system of scene.particleSystems) {
    system.animate = () => {};
    if ("_timeDelta" in system) system._timeDelta = 0;
  }
  try {
    // Without moving its cameras on, and without its animations and physics.
    Object.getPrototypeOf(scene).render.call(scene, false, true);
  } finally {
    for (const call of calls) Reflect.deleteProperty(call, "notifyObservers");
    for (const system of scene.particleSystems) Reflect.deleteProperty(system, "animate");
  }
}
