/** The game: which screen it is on, the run that goes on, and what is seen and heard of it. */
import { Container } from "pixi.js";
import { sound } from "./content-loader/sound";
import type { Kind } from "./course";
import { type From, type News, Run } from "./run";
import { type Phase, Screens } from "./view/Screens";
import { World } from "./view/World";

export type { From } from "./run";

/** Seconds between the end of a run and its result. */
const REST = 0.9;

const HEARD: Partial<Record<News["what"], string>> = {
  jump: "jump",
  stomp: "stomp",
  stomped: "crunch",
  bumped: "bump",
  home: "home",
  tired: "tired",
};

export class Game extends Container {
  phase: Phase = "title";
  run = new Run({}, () => {});
  readonly world = new World(() => this.run.stomp());
  private readonly screens = new Screens({
    jump: () => this.jump(),
    letGo: () => this.letGo(),
    stomp: () => this.stomp(),
    again: () => this.again(),
  });
  private resting = 0;

  constructor() {
    super({ label: "game" });
    this.addChild(this.world, this.screens);
    this.title();
  }

  /** Nothing is going on that ends by itself: for Scenarios, which show it like this. */
  get still(): boolean {
    return this.world.still && this.screens.still && this.phase !== "run";
  }

  title(): void {
    this.run = new Run({}, (news) => this.hear(news));
    this.world.lay(this.run);
    this.world.go("idle");
    this.show("title");
  }

  /** A new run, that stands still until he sets off. */
  start(from: From = {}): void {
    this.run = new Run(from, (news) => this.hear(news));
    this.world.lay(this.run);
    this.world.go("idle");
    this.resting = 0;
    this.show("ready");
  }

  setOff(): void {
    this.world.go("run");
    this.show("run");
    sound.play("start");
    sound.playMusic("night");
  }

  again(): void {
    this.start();
    this.setOff();
  }

  jump(): void {
    if (this.phase === "run") this.run.jump();
  }

  letGo(): void {
    this.run.letGo();
  }

  stomp(): void {
    if (this.phase === "title" || this.run.over) return;
    this.run.dive();
    this.world.stomp();
  }

  /** Space, or a tap beside the buttons. */
  press(): void {
    if (this.phase === "run") this.jump();
    else if (this.phase === "ready") this.setOff();
    else if (this.screens.still) this.again();
  }

  /** He runs into the next thing of a kind, wherever that is. */
  meet(kind: Kind): void {
    const thing = this.run.things.find((t) => t.kind === kind && !t.gone);
    if (thing) this.run.meet(thing);
  }

  fit(width: number, height: number, edge: { top: number; side: number; bottom: number }): void {
    this.world.fit(width, height);
    this.screens.fit(width, height, edge);
  }

  update(seconds: number): void {
    const { run, world, screens } = this;
    if (this.phase === "run") {
      run.update(seconds);
      if (run.over) this.resting += seconds;
      if (this.resting > REST) this.show("result");
    }
    world.update(seconds, run);
    screens.update(seconds, run);
  }

  /** What Daichi shows as the game's state. */
  state() {
    const { phase, run } = this;
    const { x, y, hearts, caps, way, over } = run;
    return { phase, x: Math.round(x), y: Math.round(y), hearts, caps, way, over: over ?? null };
  }

  private show(phase: Phase): void {
    this.phase = phase;
    if (phase === "title") sound.stopMusic();
    this.screens.show(phase, this.run);
  }

  private hear(news: News): void {
    this.world.hear(news);
    const id = news.what === "taken" ? (news.thing.kind as string) : HEARD[news.what];
    if (id) sound.play(id);
  }
}
