import {
  type AppBase,
  KEY_DOWN,
  KEY_RETURN,
  KEY_SPACE,
  type KeyboardEvent,
  Vec3,
} from "playcanvas";
import type { Assets } from "./assets";
import { type Cargo, KINDS, makeCargo } from "./cargo";
import { type Crane, makeCrane } from "./crane";
import { type Effects, makeEffects } from "./effects";
import { makeHarbour } from "./harbour";
import { newPaint } from "./looks";
import type { CameraRig } from "./scripts/camera-rig";
import { settings } from "./settings";
import { DECK, makeShip, type Ship } from "./ship";
import { type Plan, SHIPS } from "./ships";
import { Sounds } from "./sounds";
import { Hud } from "./ui/hud";
import { Result } from "./ui/result";
import { Title } from "./ui/title";

const BEST = "tipsy-cargo.best";
/** Below this (m) it is in the water. */
const WATER = -0.4;
/** Cargo that falls in soon after another (s) doesn't cost a heart as well. */
const GRACE = 1.5;

export type Phase = "title" | "loading" | "won" | "lost";

/** Where a ship's loading can begin. */
export interface From {
  /** 0 is the first ship. */
  ship?: number;
  /** How many pieces lie on it already. */
  loaded?: number;
  hearts?: number;
  score?: number;
  /** How far the pieces lie beside each other, in m. */
  crooked?: number;
}

/** The whole game: ships come one by one, and the crane loads them until one is full or all hearts are gone. */
export class Game {
  phase: Phase = "title";
  /** How long the game's own loop has run, in ms. */
  ms = 0;
  hearts = 0;
  score = 0;
  readonly crane: Crane;
  private readonly camera: CameraRig;
  private readonly effects: Effects;
  private readonly sounds: Sounds;
  private readonly hud: Hud;
  private readonly title: Title;
  private readonly result: Result;
  private ship: Ship | undefined;
  private leaving: Ship | undefined;
  private at = 0;
  /** What lies on the ship, first to last. */
  private aboard: Cargo[] = [];
  /** What was let go and doesn't lie still yet. */
  private falling: Cargo | undefined;
  private left: Plan["cargo"] = [];
  /** Perfect landings in a row. */
  private row = 0;
  private lostHearts = 0;
  private scoreBefore = 0;
  /** Seconds until the next piece hangs on the rope, and since cargo last fell in. */
  private wait = 0;
  private dry = GRACE;

  constructor(
    private readonly app: AppBase,
    private readonly assets: Assets,
  ) {
    newPaint();
    this.camera = makeHarbour(app, assets).camera;
    this.crane = makeCrane(app);
    this.effects = makeEffects(app, assets);
    this.sounds = new Sounds(app, assets);
    this.hud = new Hud(app, assets);
    this.title = new Title(app, assets);
    this.result = new Result(app, assets);
    this.hud.muted = this.sounds.muted;

    app.on("update", (dt: number) => this.update(dt));
    app.on("ui:start", () => this.begin(0));
    app.on("ui:next", () => this.next());
    app.on("ui:drop", () => this.drop());
    app.on("ui:sound", () => {
      this.sounds.muted = !this.sounds.muted;
      this.hud.muted = this.sounds.muted;
      this.sounds.play("tap");
    });
    app.on("cargo:touched", (cargo: Cargo) => this.touched(cargo));
    app.on("cargo:landed", (cargo: Cargo) => this.landed(cargo));
    app.on("ship:moored", () => this.hang());
    app.keyboard?.on("keydown", ({ key, event }: KeyboardEvent) => {
      if (event?.repeat || ![KEY_SPACE, KEY_RETURN, KEY_DOWN].includes(key ?? 0)) return;
      if (this.phase === "loading") this.drop();
      else if (this.phase === "title") this.begin(0);
      else this.next();
    });
    this.toTitle();
  }

  get plan(): Plan {
    return SHIPS[this.at] as Plan;
  }

  /** How many pieces lie on the ship. */
  get loaded(): number {
    return this.aboard.length;
  }

  /** Nothing falls or sails; the crane swings on. */
  get still(): boolean {
    return (
      !this.falling &&
      !this.leaving &&
      (this.phase === "title" || this.ship?.state === "moored") &&
      this.aboard.every(({ entity }) => (entity.rigidbody?.linearVelocity.length() ?? 0) < 0.3)
    );
  }

  state() {
    const { phase, at, loaded, hearts, score, row } = this;
    return { phase, ship: at + 1, loaded, of: this.plan.cargo.length, hearts, score, row };
  }

  toTitle() {
    this.clear();
    this.phase = "title";
    this.at = 0;
    this.score = 0;
    this.ship = makeShip(this.app, this.assets, SHIPS[0] as Plan);
    this.camera.jump(-1.5);
    this.crane.reset(DECK + 1);
    this.hud.hide();
    this.result.hide();
    this.title.show(Number(localStorage.getItem(BEST) ?? 0));
  }

  /** The next ship backs in to be loaded. */
  begin(ship: number) {
    this.sounds.play("tap");
    this.sounds.music();
    this.prepare({ ship, score: ship === 0 ? 0 : this.score });
    this.ship?.come();
  }

  /** A ship lies there with some of its cargo, and the crane has the next piece: for Scenarios. */
  start(from: From = {}) {
    this.leaving?.entity.destroy();
    this.leaving = undefined;
    this.prepare(from);
    const { cargo } = this.plan;
    let top = DECK;
    cargo.slice(0, from.loaded ?? 0).forEach((kind, i) => {
      const piece = makeCargo(this.app, this.assets, kind);
      const high = KINDS[kind].size[1];
      const beside = (i % 2 === 0 ? 1 : -1) * (from.crooked ?? 0.04);
      piece.entity.rigidbody?.teleport(new Vec3(beside, top + high / 2, 0));
      piece.rest();
      top += high;
      this.aboard.push(piece);
    });
    this.left = cargo.slice(from.loaded ?? 0);
    this.camera.jump(this.top - DECK);
    this.crane.reset(this.top);
    this.tell();
    this.hang();
  }

  /** The crane lets go of what hangs on it. */
  drop() {
    if (this.phase !== "loading") return;
    const cargo = this.crane.drop();
    if (!cargo) return;
    this.falling = cargo;
    this.sounds.play("drop");
    this.hud.dropped();
  }

  /** Lets go right over the middle of the tower: a perfect landing. */
  dropPerfectly() {
    const { cargo } = this.crane;
    if (!cargo) return;
    this.drop();
    const over = this.aboard.at(-1)?.entity.getPosition().x ?? 0;
    cargo.entity.rigidbody?.teleport(new Vec3(over, this.top + 1.6, 0), new Vec3());
    if (cargo.entity.rigidbody) cargo.entity.rigidbody.linearVelocity = Vec3.ZERO;
  }

  /** Throws what hangs on the crane into the water. */
  dropBeside() {
    const { cargo } = this.crane;
    if (!cargo) return;
    this.drop();
    cargo.entity.rigidbody?.teleport(new Vec3(3, this.top + 0.5, 0), new Vec3());
  }

  giveHeart() {
    this.hearts = Math.min(settings.round.hearts, this.hearts + 1);
    this.tell();
  }

  /** Ends the loading the way you say. */
  finish(how: "won" | "lost") {
    if (how === "won") this.win();
    else this.lose();
  }

  /** The highest point of what is aboard, in m. */
  private get top(): number {
    return this.aboard.reduce(
      (top, { entity, height }) => Math.max(top, entity.getPosition().y + height / 2),
      DECK,
    );
  }

  private clear() {
    for (const { entity } of this.aboard) entity.destroy();
    this.falling?.entity.destroy();
    this.crane.cargo?.entity.destroy();
    this.crane.cargo = null;
    this.ship?.entity.destroy();
    this.aboard = [];
    this.falling = undefined;
    this.ship = undefined;
  }

  private prepare({ ship = 0, hearts = settings.round.hearts, score = 0 }: From) {
    this.clear();
    this.phase = "loading";
    this.at = Math.min(SHIPS.length - 1, ship);
    this.hearts = hearts;
    this.lostHearts = 0;
    this.score = score;
    this.scoreBefore = score;
    this.row = 0;
    this.wait = 0;
    this.dry = GRACE;
    this.left = [...this.plan.cargo];
    this.ship = makeShip(this.app, this.assets, this.plan);
    this.camera.over = 0;
    this.crane.over = DECK;
    this.title.hide();
    this.result.hide();
    this.hud.show(settings.round.hearts, this.at === 0);
    this.tell();
  }

  /** The next piece hangs on the crane. */
  private hang() {
    const kind = this.left.shift();
    if (kind && this.phase === "loading") this.crane.take(makeCargo(this.app, this.assets, kind));
  }

  private tell() {
    const { loaded, score, hearts, plan } = this;
    this.hud.set({ loaded, of: plan.cargo.length, score, hearts });
  }

  private touched({ entity, kind }: Cargo) {
    const { x, y } = entity.getPosition();
    const heavy = KINDS[kind].mass > 2;
    this.effects.dust(x, y - KINDS[kind].size[1] / 2);
    this.sounds.play("land", heavy ? 0.7 : 1);
    this.camera.bump(heavy ? 1.8 : 1);
  }

  private landed(cargo: Cargo) {
    if (cargo !== this.falling) return;
    this.falling = undefined;
    const { x, y } = cargo.entity.getPosition();
    const below = this.aboard.at(-1)?.entity.getPosition().x ?? 0;
    const onTop = y > this.top - 0.1;
    this.aboard.push(cargo);
    const { points, perfect } = settings.round;
    const good = onTop && Math.abs(x - below) <= perfect;
    this.row = good ? this.row + 1 : 0;
    this.score += Math.round(points.landed * KINDS[cargo.kind].worth) + points.perfect * this.row;
    if (good) {
      this.effects.sparks(x, y);
      this.sounds.play("perfect", 1 + Math.min(7, this.row - 1) * 0.09);
      this.hud.say(this.row > 1 ? `Perfect ×${this.row}!` : "Perfect!");
    }
    this.camera.over = this.top - DECK;
    this.crane.over = this.top;
    this.tell();
    this.wait = settings.crane.next;
  }

  private fellIn(cargo: Cargo) {
    const { x } = cargo.entity.getPosition();
    this.effects.splash(x);
    this.sounds.play("splash", 0.92 + Math.random() * 0.16);
    if (cargo === this.falling) this.falling = undefined;
    this.aboard = this.aboard.filter((other) => other !== cargo);
    cargo.entity.destroy();
    if (this.phase !== "loading") return;
    // It has to be loaded after all.
    this.left.unshift(cargo.kind);
    this.row = 0;
    if (this.dry >= GRACE) {
      this.hearts -= 1;
      this.lostHearts += 1;
      this.camera.bump(2);
    }
    this.dry = 0;
    this.camera.over = this.top - DECK;
    this.crane.over = this.top;
    this.tell();
    this.wait = settings.crane.next;
    if (this.hearts <= 0) this.lose();
  }

  private win() {
    if (this.phase !== "loading") return;
    this.phase = "won";
    this.crane.cargo?.entity.destroy();
    this.crane.cargo = null;
    const { ship } = this;
    ship?.leave(this.aboard);
    this.leaving = ship;
    this.ship = undefined;
    this.aboard = [];
    this.sounds.play("horn");
    this.sounds.play("win");
    const last = this.at === SHIPS.length - 1;
    if (last) this.keepBest();
    this.result.show({
      title: last ? "Harbour cleared!" : "All aboard!",
      stars: Math.max(1, 3 - this.lostHearts),
      score: this.score,
      next: last ? "Back" : "Next ship",
    });
  }

  private lose() {
    if (this.phase !== "loading") return;
    this.phase = "lost";
    this.keepBest();
    this.sounds.play("lose");
    this.result.show({
      title: "Splash! All wet",
      stars: 0,
      score: this.score,
      next: "Try again",
    });
  }

  private keepBest() {
    const best = Math.max(this.score, Number(localStorage.getItem(BEST) ?? 0));
    localStorage.setItem(BEST, String(best));
  }

  private next() {
    if (this.phase === "won" && this.at < SHIPS.length - 1) return this.begin(this.at + 1);
    if (this.phase === "won") return this.toTitle();
    // The same ship again, with the points from before it.
    this.score = this.scoreBefore;
    this.begin(this.at);
  }

  private update(dt: number) {
    this.ms += dt * 1000;
    this.dry += dt;
    this.app.systems.rigidbody?.gravity.set(0, -settings.crane.heavy, 0);
    this.crane.hurry = 1 + this.loaded * settings.crane.swing.quicker;
    this.hud.update(dt);
    for (const cargo of [...this.aboard, this.falling])
      if (cargo && cargo.entity.getPosition().y < WATER) this.fellIn(cargo);
    if (this.leaving?.gone) {
      this.leaving.entity.destroy();
      this.leaving = undefined;
    }
    if (this.phase !== "loading" || this.falling || this.crane.cargo) return;
    if (this.ship?.state !== "moored") return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.left.length > 0) this.hang();
    else if (this.still) this.win();
  }
}
