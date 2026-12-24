/**
 * The dev link for a Three.js game, added to the page by `daichiLink()`
 * and never part of the game's code or build. It finds what the game draws (its renderer, scene
 * and camera) from the first frame it renders, so the hierarchy, picking, hand edits and the
 * live link work with nothing added to the game; it notes what happened (sounds, the game's feel
 * files) for takes and Scenario checks; it loads the Scenario files in
 * `.daichi/scenarios/` and shows each of the game's own content files alone on Daichi's stage.
 *
 * A Scenario's `run` gets `{ renderer, scene, camera, game }`; `game` is whatever the game's
 * code put on `window.game` for dev. Its second argument is the toolkit (`kit.ts`).
 */

import { registerActions } from "@daichi/kit/actions";
import { installBot } from "@daichi/kit/bot";
import { installCheck } from "@daichi/kit/check";
import {
  actionFiles,
  alone,
  content,
  forwardFiles,
  rigFiles,
  scenarioFiles,
  stageElement,
  whenLoaded,
} from "@daichi/kit/files";
import { registerScenarios } from "@daichi/kit/scenarios";
import { makeKit } from "@daichi/kit/toolkit";
import { BUILT_EVENT } from "@daichi/runtime/content/dev";
import type { DomLayout } from "@daichi/runtime/dom/ui";
import type { Camera } from "three";
import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { GameCharacters } from "../loader/gameCharacters";
import type { RendererLike } from "../loader/util";
import { DaichiThree } from "./game";
import { installHappened } from "./happened";

// Pausing a game that runs its own frame loop freezes the whole game: its frames are held, its
// clock (`performance.now`, `Date.now`, frame times) stops, and its sound and videos stop, until
// Daichi resumes it. Daichi's own loop keeps the real frames.
const real = window.requestAnimationFrame.bind(window);
const realNow = performance.now.bind(performance);
const realDate = Date.now;
let held: FrameRequestCallback[] | undefined;
/** Real time the hold began, and the real ms the game's clock has lost to holds. */
let heldAt = 0;
let lost = 0;
const gameNow = () => (held ? heldAt : realNow()) - lost;
performance.now = gameNow;
Date.now = () => realDate() - (realNow() - gameNow());
window.requestAnimationFrame = (cb) => {
  if (!held) return real((t) => cb(t - lost));
  held.push(cb);
  return 0;
};
const contexts: AudioContext[] = [];
const RealContext = window.AudioContext;
if (RealContext)
  window.AudioContext = class extends RealContext {
    constructor(options?: AudioContextOptions) {
      super(options);
      contexts.push(this);
    }
  };
const media = new Set<HTMLMediaElement>();
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
  media.add(this);
  return play.call(this);
};
let silenced: { contexts: AudioContext[]; media: HTMLMediaElement[] } | undefined;
const hold = (on: boolean) => {
  if (on) {
    if (held) return;
    held = [];
    heldAt = realNow();
    silenced = {
      contexts: contexts.filter((c) => c.state === "running"),
      media: [...media].filter((el) => !el.paused),
    };
    for (const c of silenced.contexts) void c.suspend();
    for (const el of silenced.media) el.pause();
    return;
  }
  if (!held) return;
  const waiting = held;
  lost += realNow() - heldAt;
  held = undefined;
  for (const c of silenced?.contexts ?? []) void c.resume();
  for (const el of silenced?.media ?? []) void play.call(el).catch(() => {});
  silenced = undefined;
  for (const cb of waiting) real((t) => cb(t - lost));
};
/** While held, runs the game's waiting frame once, 1/60 s later on its clock. */
const stepHeld = () => {
  if (!held) return;
  const waiting = held;
  held = [];
  lost -= 1000 / 60;
  for (const cb of waiting) real(() => cb(gameNow()));
};

let m: DaichiThree | undefined;
/** Screens the game's own loader opened before the link knew the game. */
const opened = new Set<DomLayout>();
const link = (made: DaichiThree) => {
  m = made;
  made.loop.raf = real;
  made.loop.onPause = hold;
  made.loop.onStep = stepHeld;
};

if (alone) {
  // One screen or actor alone: Daichi's own renderer shows it over the page.
  new GameCharacters(rigFiles);
  whenLoaded(() => {
    const parent = stageElement();
    const renderer = new WebGLRenderer({ antialias: true });
    const size = () => renderer.setSize(Math.max(innerWidth, 1), Math.max(innerHeight, 1));
    renderer.setPixelRatio(devicePixelRatio);
    size();
    parent.appendChild(renderer.domElement);
    addEventListener("resize", size);
    link(
      new DaichiThree(content, { renderer, scene: new Scene(), camera: new PerspectiveCamera() }),
    );
  });
} else {
  installHappened();
  // Three calls a scene's `onBeforeRender` with what draws it: the first frame drawn to the
  // canvas (not to a texture) tells which renderer, scene and camera are the game's.
  type Before = (renderer: RendererLike, scene: Scene, camera: Camera, target: unknown) => void;
  const proto = Scene.prototype as unknown as { onBeforeRender: Before };
  const before = proto.onBeforeRender;
  proto.onBeforeRender = function (this: Scene, renderer, scene, camera, target) {
    if (!m && !target && renderer?.domElement?.isConnected) {
      link(new DaichiThree(content, { renderer, scene: this, camera }));
      const made = m as unknown as DaichiThree;
      forwardFiles(made.page);
      for (const h of opened) made.ui.adopt(h);
      opened.clear();
      const { probes } = made.page;
      const game = {
        renderer,
        scene: this,
        camera,
        get game() {
          return (window as { game?: unknown }).game;
        },
      };
      // Daichi can't see a Three game's own animations, so `settled` only waits a few frames.
      const kit = () =>
        makeKit({
          canvas: () => renderer.domElement,
          watch: (...w) => probes.watch(...w),
        });
      installCheck(
        registerScenarios(probes, scenarioFiles, game, kit),
        (done) => done(),
        undefined,
        () => {
          const c = camera as Camera & { zoom?: number };
          return {
            cameras: [{ name: "camera", x: c.position.x, y: c.position.y, zoom: c.zoom ?? 1 }],
            timeScale: made.loop.effectiveScale,
          };
        },
      );
      registerActions(probes, actionFiles, game, kit);
      if (made.page.mode.bot) installBot(probes, scenarioFiles);
    }
    before.call(this, renderer, scene, camera, target);
  };
}

// A screen the game's own loader opened (or laid out again): open here too.
window.addEventListener(BUILT_EVENT, (e) => {
  const d = (e as CustomEvent<{ kind?: string; object?: DomLayout }>).detail;
  if (d?.kind !== "layout" || !d.object || alone) return;
  if (m) m.ui.adopt(d.object);
  else opened.add(d.object);
});
