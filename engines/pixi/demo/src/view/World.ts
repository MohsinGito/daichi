/** Draws a run: the woods, what stands on the way, and him. */
import { Container, Graphics, Sprite } from "pixi.js";
import { characters, RIG_SIGNAL } from "../content-loader/characters";
import { HOME, type Kind, type Thing } from "../course";
import type { News, Run } from "../run";
import { art, COLOR } from "./art";
import { Sparks } from "./Sparks";
import { Woods } from "./Woods";

/** Always in view, in px of the world. */
const SEEN = { width: 980, height: 720 };
const HERO = { x: 0.24, scale: 0.5 };
/** Where the middle of his door is, past the end of the way. */
const DOOR = 190;

export class World extends Container {
  readonly hero = characters.make("pangolin", { label: "Pangolin", scale: HERO.scale });
  readonly sparks = new Sparks();
  /** What he does when nothing else is asked of him. */
  private gait = "idle";
  private readonly woods = new Woods();
  /** Everything that stands on the way; its 0, 0 is the start, on the ground. */
  private readonly path = new Container({ label: "path" });
  private readonly shadow = new Graphics({ label: "shadow" })
    .ellipse(0, 6, 105, 13)
    .fill({ color: COLOR.night, alpha: 0.45 });
  private readonly burrow = new Sprite({
    label: "Burrow",
    texture: art.burrow,
    anchor: { x: 0.52, y: 0.97 },
    x: HOME + DOOR,
    scale: 1.35,
  });
  private readonly things = new Map<Thing, Sprite>();
  private seen = { width: 0, height: 0, ground: 0, hero: 0 };
  private time = 0;
  private shaking = 0;

  /** `quake` is called when his stomp lands: the beat "hit" of his attack, as it was animated. */
  constructor(quake: () => void) {
    super({ label: "world" });
    // The game's own clock moves him, so he stands still when it does.
    this.hero.autoUpdate = false;
    this.hero.on(RIG_SIGNAL, () => quake());
    this.path.addChild(this.shadow, this.burrow, this.hero, this.sparks);
    this.addChild(this.woods, this.path, this.woods.ferns);
  }

  /** Nothing moves that will come to rest by itself. */
  get still(): boolean {
    return this.sparks.still && !this.shaking && this.hero.current()?.name !== "hit";
  }

  /** Fills a screen of this size, in CSS pixels. */
  fit(width: number, height: number): void {
    const scale = Math.min(width / SEEN.width, height / SEEN.height);
    this.scale.set(scale);
    const seen = { width: width / scale, height: height / scale };
    const ground = seen.height - 150 - (seen.height - SEEN.height) * 0.3;
    this.seen = { ...seen, ground, hero: seen.width * HERO.x };
    this.woods.fit(seen.width, seen.height, ground);
  }

  /** Puts a new run's things out. */
  lay(run: Run): void {
    this.sparks.clear();
    this.shaking = 0;
    for (const sprite of this.things.values()) sprite.destroy();
    this.things.clear();
    for (const thing of run.things) {
      if (thing.gone) continue;
      const sprite = new Sprite({
        label: thing.kind,
        texture: art[thing.kind],
        x: thing.x,
        y: -thing.y,
        anchor: 0.5,
      });
      this.things.set(thing, sprite);
      this.path.addChildAt(sprite, 2);
    }
    this.hero.reset();
  }

  /** Walks, or stands. */
  go(gait: "run" | "idle"): void {
    this.gait = gait;
    this.hero.play(gait, { mix: 0.2 });
  }

  stomp(): void {
    if (this.hero.current()?.name === "attack") return;
    this.hero.play("attack", { speed: 2.4, mix: 0.05 });
    this.hero.queue(this.gait);
  }

  /** Shows what just happened. */
  hear(news: News): void {
    const { hero, sparks } = this;
    switch (news.what) {
      case "jump":
      case "land":
        sparks.burst(hero.x - 30, 0, 5, 0xcbbf9a, 130);
        break;
      case "stomp":
        sparks.burst(hero.x + 90, 0, 12, 0xcbbf9a, 330);
        this.shaking = 0.25;
        break;
      case "taken":
        this.things.get(news.thing)?.destroy();
        sparks.burst(news.thing.x, -news.thing.y, 6, COLOR.glow, 180);
        break;
      case "stomped":
        this.knock(news.thing, 160);
        break;
      case "bumped":
        this.knock(news.thing, 420);
        hero.play("hit", { mix: 0.05 });
        hero.queue(this.gait);
        this.shaking = 0.4;
        break;
      case "home":
      case "tired":
        this.go("idle");
    }
    if (news.what === "taken" || news.what === "stomped" || news.what === "bumped")
      this.things.delete(news.thing);
  }

  /** Knocks a thing off the way. */
  private knock(thing: Thing, vx: number): void {
    const sprite = this.things.get(thing);
    if (sprite) this.sparks.fly(sprite, { vx, vy: -620, falls: 1900, turns: 9, lasts: 0.8 });
  }

  update(seconds: number, run: Run): void {
    this.time += seconds;
    this.shaking = Math.max(0, this.shaking - seconds);
    this.place(run);
    this.hero.advance(seconds);
    this.sparks.update(seconds);
    for (const [thing, sprite] of this.things) this.sway(thing.kind, sprite, thing);
  }

  private place(run: Run): void {
    const { hero, seen, shadow, path } = this;
    hero.position.set(run.x, -run.y);
    hero.rotation = run.flying ? -Math.max(-0.3, Math.min(0.3, run.rising / 4200)) : 0;
    hero.alpha = run.shaken && !run.over && Math.floor(this.time * 12) % 2 ? 0.45 : 1;
    shadow.x = run.x;
    shadow.scale.set(1 - Math.min(0.5, run.y / 700));
    const shake = Math.round(Math.sin(this.time * 70) * this.shaking * 26);
    path.position.set(seen.hero - run.x, seen.ground + shake);
    this.woods.pass(run.x);
  }

  /** Caps bob, beetles rock, bats flap; each thing starts somewhere else in its sway. */
  private sway(kind: Kind, sprite: Sprite, { x, y }: Thing): void {
    const turn = this.time * 5 + x;
    if (kind === "glowcap" || kind === "heart") sprite.y = -y + Math.sin(turn) * 5;
    if (kind === "beetle") sprite.rotation = Math.sin(turn * 2) * 0.05;
    if (kind === "bat") {
      sprite.y = -y + Math.sin(turn) * 10;
      sprite.scale.y = 0.85 + 0.2 * Math.sin(turn * 3);
    }
  }
}
