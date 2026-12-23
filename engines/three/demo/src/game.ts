/**
 * The rules. A round stands still until the player first steers, then runs in fixed steps, so the
 * same steering always gives the same round.
 */
import { MathUtils } from "three";
import { content, type DomLayout } from "./content-loader";
import type { Input } from "./input";
import { CRYSTALS, HALF, ISLANDS, PATROLS, SHORE, START } from "./level";
import { sound } from "./sound";
import type { World } from "./world";

const STEP = 1 / 60;
/** Seconds: the camera's move between title and round, and the crystals coming up. */
const SETTLE = 0.9;
const BOOST = { lasts: 0.35, wait: 1.2 };
/** Seconds without another hit after one. */
const SAFE = 1.5;
/** How near a drone's middle the skiff is hit, in metres: its red ring and half the skiff. */
const RING = 1.5;
const CHAIN = { seconds: 2.5, most: 5 };
const BONUS = { second: 10, hull: 50 };

export type Ending = "won" | "time" | "sunk";

/** Where a round starts: at its beginning, or further on. */
export interface From {
  /** Seconds of light left. */
  left?: number;
  /** Crystals already aboard, the first ones of the level's list. */
  aboard?: number;
  /** Hits already taken. */
  hits?: number;
  score?: number;
  at?: { x: number; z: number; heading: number };
}

const fresh = () => ({
  elapsed: 0,
  /** Seconds of light given on top of the round's own. */
  extra: 0,
  score: 0,
  hits: 0,
  chain: 0,
  chainLeft: 0,
  safe: 0,
  boost: 0,
  boostWait: 0,
  x: START.x,
  z: START.z,
  vx: 0,
  vz: 0,
  heading: START.heading,
  /** Metres each drone has flown. */
  flown: 0,
  taken: CRYSTALS.map(() => false),
});

export class Game {
  phase: "title" | "ready" | "play" | "over" = "title";
  private round = fresh();
  private readonly skiffIs = content.config<{
    speed: number;
    grip: number;
    boost: number;
    reach: number;
  }>("skiff");
  private readonly roundIs = content.config<{
    seconds: number;
    hull: number;
    droneSpeed: number;
    points: number;
  }>("round");
  private screen: DomLayout | undefined;
  private shown = "";
  /** 0 at a phase's start, 1 once what comes in has come in. */
  private settled = 0;
  /** 0 is the title's view, 1 the round's. */
  private view = 0;
  private late = 0;

  constructor(
    private readonly world: World,
    private readonly input: Input,
  ) {
    this.title();
  }

  title(): void {
    this.round = fresh();
    this.enter("title");
    this.screen = content.screen("title").on("play", () => this.start());
  }

  start(from: From = {}): void {
    const r = fresh();
    if (from.left !== undefined) r.elapsed = this.roundIs.seconds - from.left;
    r.flown = r.elapsed * this.roundIs.droneSpeed;
    r.hits = from.hits ?? 0;
    r.score = from.score ?? 0;
    r.taken = r.taken.map((_, i) => i < (from.aboard ?? 0));
    if (from.at) Object.assign(r, from.at);
    this.round = r;
    this.enter("ready");
    this.screen = content.screen("hud", this.numbers());
    sound("start");
  }

  /** Enter or Space: whatever the open screen's button does. */
  confirm(): void {
    if (this.settled === 1 && (this.phase === "title" || this.phase === "over")) this.start();
  }

  boost(): void {
    const r = this.round;
    if (this.phase !== "play" || r.boostWait > 0) return;
    r.boost = BOOST.lasts;
    r.boostWait = BOOST.wait;
    sound("boost");
  }

  /** Seconds of light left. */
  get left(): number {
    return Math.max(0, this.roundIs.seconds + this.round.extra - this.round.elapsed);
  }

  get aboard(): number {
    return this.round.taken.filter(Boolean).length;
  }

  /** Whether nothing moves on its own any more: a round waiting for its player, a screen. */
  get still(): boolean {
    const r = this.round;
    const target = this.phase === "title" ? 0 : 1;
    return (
      this.phase !== "play" &&
      this.settled === 1 &&
      this.view === target &&
      r.safe + r.chainLeft === 0
    );
  }

  addLight(seconds: number): void {
    this.round.extra += seconds;
  }

  /** Takes a crystal aboard: the next one still out there unless told which. */
  collect(index = this.round.taken.indexOf(false)): void {
    const r = this.round;
    if (index < 0 || r.taken[index]) return;
    r.taken[index] = true;
    r.chain = r.chainLeft > 0 ? Math.min(r.chain + 1, CHAIN.most) : 1;
    r.chainLeft = CHAIN.seconds;
    const points = this.roundIs.points * r.chain;
    r.score += points;
    content.feel("pickup", this.world.skiff, { points });
    sound("pickup");
    if (r.taken.every(Boolean)) this.finish("won");
  }

  /** A drone's hit, pushing the skiff away from `from`. */
  crash(from = { x: this.round.x, z: this.round.z - 1 }): void {
    const r = this.round;
    r.hits++;
    r.safe = SAFE;
    r.chainLeft = 0;
    const away = Math.atan2(r.x - from.x, r.z - from.z);
    r.vx = Math.sin(away) * 7;
    r.vz = Math.cos(away) * 7;
    content.feel("crash", this.world.skiff);
    sound("crash");
    if (r.hits >= this.roundIs.hull) this.finish("sunk");
  }

  finish(how: Ending): void {
    const r = this.round;
    if (how === "won") r.taken.fill(true);
    const hull = Math.max(0, this.roundIs.hull - r.hits);
    const bonus = how === "won" ? Math.ceil(this.left) * BONUS.second + hull * BONUS.hull : 0;
    r.score += bonus;
    r.safe = r.chainLeft = r.boost = 0;
    const out = CRYSTALS.length - this.aboard;
    const missed = `${out} ${out === 1 ? "crystal is" : "crystals are"} still out there.`;
    const [title, line] = {
      won: ["Lagoon cleared", "Every crystal is safe aboard."],
      time: ["Out of light", missed],
      sunk: ["The skiff is sunk", missed],
    }[how] as [string, string];
    this.enter("over");
    const crystals = `${this.aboard} / ${CRYSTALS.length}`;
    const texts = { title, line, crystals, bonus: String(bonus), score: String(r.score) };
    this.screen = content.screen("result", texts).on("again", () => this.start());
    sound(how === "won" ? "win" : "lose");
  }

  /** What the round is like now, in plain values. */
  state() {
    const { x, z, score, hits, chain, taken } = this.round;
    const { phase, left, aboard, still } = this;
    return { phase, still, left, score, aboard, hits, chain, x, z, taken, drones: this.drones() };
  }

  /** One drawn frame, `dt` seconds of game time after the last. */
  frame(dt: number): void {
    this.settled = Math.min(1, this.settled + dt / SETTLE);
    const way = this.phase === "title" ? -1 : 1;
    this.view = MathUtils.clamp(this.view + (way * dt) / SETTLE, 0, 1);
    // A hair early counts, so a frame of exactly one step is always one step.
    for (this.late += dt; this.late > STEP - 1e-4; this.late -= STEP) this.step();
    if (this.phase === "ready" || this.phase === "play") this.updateHud();
    this.draw();
  }

  private step(): void {
    const steer = this.input.steer();
    if (this.phase === "ready" && (steer.x || steer.z)) this.phase = "play";
    const r = this.round;
    r.safe = Math.max(0, r.safe - STEP);
    r.chainLeft = Math.max(0, r.chainLeft - STEP);
    if (this.phase !== "play") return;
    r.elapsed += STEP;
    r.flown += this.roundIs.droneSpeed * STEP;
    r.boost = Math.max(0, r.boost - STEP);
    r.boostWait = Math.max(0, r.boostWait - STEP);
    this.move(steer);
    const near = (at: { x: number; z: number }, reach: number) =>
      Math.hypot(at.x - r.x, at.z - r.z) < reach;
    CRYSTALS.forEach((c, i) => {
      if (!r.taken[i] && near(c, this.skiffIs.reach)) this.collect(i);
    });
    const hit = this.drones().find((d) => near(d, RING));
    if (hit && r.safe === 0 && this.phase === "play") this.crash(hit);
    if (this.left === 0 && this.phase === "play") this.finish("time");
  }

  private move(steer: { x: number; z: number }): void {
    const r = this.round;
    const { speed, grip, boost } = this.skiffIs;
    const top = speed * (r.boost > 0 ? boost : 1);
    const follow = Math.min(1, grip * STEP);
    r.vx += (steer.x * top - r.vx) * follow;
    r.vz += (steer.z * top - r.vz) * follow;
    r.x = MathUtils.clamp(r.x + r.vx * STEP, -HALF.x, HALF.x);
    r.z = MathUtils.clamp(r.z + r.vz * STEP, -HALF.z, HALF.z);
    for (const i of ISLANDS) {
      const away = Math.hypot(r.x - i.x, r.z - i.z);
      const shore = SHORE * i.size;
      if (away >= shore || away === 0) continue;
      r.x = i.x + ((r.x - i.x) / away) * shore;
      r.z = i.z + ((r.z - i.z) / away) * shore;
    }
    if (steer.x || steer.z) {
      const turn = Math.atan2(-steer.x, -steer.z) - r.heading;
      r.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, 9 * STEP);
    }
  }

  private drones(): { x: number; z: number; turn: number }[] {
    return PATROLS.map((p) => {
      const at = p.start * Math.PI * 2 + (p.way * this.round.flown * 2) / (p.rx + p.rz);
      const x = p.x + Math.cos(at) * p.rx;
      const z = p.z + Math.sin(at) * p.rz;
      const turn = Math.atan2(Math.sin(at) * p.rx * p.way, -Math.cos(at) * p.rz * p.way);
      return { x, z, turn };
    });
  }

  /** Each phase has its own screen: the one before closes. */
  private enter(phase: Game["phase"]): void {
    this.phase = phase;
    this.settled = 0;
    this.screen?.close();
    this.shown = "";
  }

  private numbers() {
    const { score, hits, chain, chainLeft } = this.round;
    const hull = Math.max(0, Math.round(this.roundIs.hull));
    return {
      crystals: `${this.aboard} / ${CRYSTALS.length}`,
      clock: String(Math.ceil(this.left)),
      score: String(score),
      chain: chainLeft > 0 && chain > 1 ? `Chain x${chain}` : "",
      hull: Array.from({ length: hull }, (_, i) => ({ on: i < hull - hits })),
      ready: this.phase === "ready",
    };
  }

  /** The HUD is laid out again only when something on it changed. */
  private updateHud(): void {
    const numbers = this.numbers();
    const text = JSON.stringify(numbers);
    if (text === this.shown) return;
    this.shown = text;
    this.screen?.set(numbers);
  }

  private draw(): void {
    const { world, round: r } = this;
    const { skiff } = world;
    skiff.position.set(r.x, Math.sin(r.elapsed * 5) * 0.05, r.z);
    skiff.rotation.y = r.heading;
    skiff.visible = Math.floor(r.safe * 10) % 2 === 0;
    const flame = skiff.getObjectByName("Flame");
    if (flame) flame.visible = r.boost > 0;
    CRYSTALS.forEach((at, i) => {
      const gem = world.crystals[i];
      const glow = world.glows[i];
      if (!gem || !glow) return;
      gem.visible = glow.visible = !r.taken[i];
      gem.position.set(at.x, Math.sin(r.elapsed * 2.4 + i) * 0.1, at.z);
      gem.rotation.y = r.elapsed * 1.6 + i;
      gem.scale.setScalar(rise(this.settled, i / CRYSTALS.length));
    });
    this.drones().forEach((at, i) => {
      world.drones[i]?.position.set(at.x, 0, at.z);
      world.drones[i]?.rotation.set(0, at.turn, 0);
    });
    world.daylight(this.left / (this.roundIs.seconds + r.extra));
    world.look(MathUtils.smootherstep(this.view, 0, 1));
  }
}

/** The crystals come up one after another: how big one is, `k` of the way through. */
function rise(k: number, order: number): number {
  const t = MathUtils.clamp((k - order * 0.5) * 2, 0, 1) - 1;
  return Math.max(0.001, 1 + 2.7 * t ** 3 + 1.7 * t ** 2);
}
