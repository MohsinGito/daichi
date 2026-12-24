/**
 * The rules of a run, without a picture of it: where he is, what he meets, how it ends. It goes in
 * steps of one length and nothing in it is left to chance, so a run plays the same every time.
 */
import { course, HOME, type Kind, type Thing } from "./course";
import { values as tuning } from "./tuning/pangolin.tuning.json";

const STEP = 1 / 120;
/** How fast he comes down when he stomps in the air, in px/s. */
const DIVE = 1900;
/** Half of what counts as him and half of what counts as a thing, to the side and up. */
const HIM = { x: 62, y: 44 };
const REACH: Record<Thing["kind"], { x: number; y: number }> = {
  glowcap: { x: 70, y: 74 },
  heart: { x: 70, y: 74 },
  log: { x: 50, y: 34 },
  stone: { x: 38, y: 56 },
  beetle: { x: 42, y: 34 },
  bat: { x: 46, y: 26 },
};

/** Where a run starts: at its beginning, or further on. */
export interface From {
  /** How much of the way is behind him, 0 to 1. */
  way?: number;
  /** Just before the first of these. */
  before?: Kind;
  hearts?: number;
  caps?: number;
}

export type News =
  | { what: "jump" | "land" | "stomp" | "home" | "tired" }
  | { what: "taken" | "bumped" | "stomped"; thing: Thing };

export class Run {
  readonly things = course();
  /** How far he is, and how high his feet are. */
  x: number;
  y = 0;
  hearts: number;
  caps: number;
  over: "home" | "tired" | undefined;
  /** Seconds in which nothing hurts him. */
  shaken = 0;
  private up = 0;
  private left = 0;

  /** `tell` hears what happens, as it happens. */
  constructor(
    from: From,
    private readonly tell: (news: News) => void,
  ) {
    const first = this.things.find((t) => t.kind === from.before);
    this.x = first ? first.x - 230 : HOME * (from.way ?? 0);
    this.hearts = from.hearts ?? tuning.hearts;
    this.caps = from.caps ?? 0;
    for (const thing of this.things) thing.gone = thing.x < this.x + 200;
  }

  /** How much of the way is behind him, 0 to 1. */
  get way(): number {
    return Math.min(1, this.x / HOME);
  }

  get speed(): number {
    const { speed, hurry } = tuning.run;
    return speed + (hurry - speed) * this.way;
  }

  /** How fast he goes up, in px/s. */
  get rising(): number {
    return this.up;
  }

  get flying(): boolean {
    return this.y > 0;
  }

  jump(): void {
    if (this.over || this.flying) return;
    const { height, time } = tuning.jump;
    this.up = (4 * height) / time;
    this.y = 0.01;
    this.tell({ what: "jump" });
  }

  /** The press ends: a jump still on its way up becomes a hop. */
  letGo(): void {
    if (this.up > 0) this.up *= tuning.jump.hop;
  }

  /** In the air a stomp starts with coming down. */
  dive(): void {
    if (this.flying) this.up = -DIVE;
  }

  /** The ground shakes: the beetles just ahead turn over. */
  stomp(): void {
    if (this.over) return;
    this.tell({ what: "stomp" });
    for (const thing of this.things) {
      const ahead = thing.x - this.x;
      if (thing.gone || thing.kind !== "beetle" || ahead < -80 || ahead > tuning.stomp.reach)
        continue;
      thing.gone = true;
      this.caps += tuning.stomp.caps;
      this.tell({ what: "stomped", thing });
    }
  }

  addHeart(): void {
    this.hearts = Math.min(tuning.hearts, this.hearts + 1);
  }

  update(seconds: number): void {
    this.left += seconds;
    for (; this.left >= STEP && !this.over; this.left -= STEP) this.step();
  }

  private step(): void {
    this.x += this.speed * STEP;
    this.shaken = Math.max(0, this.shaken - STEP);
    if (this.flying) {
      const { height, time } = tuning.jump;
      this.y += this.up * STEP;
      this.up -= ((8 * height) / time ** 2) * STEP;
      if (this.y <= 0) {
        this.y = 0;
        this.up = 0;
        this.tell({ what: "land" });
      }
    }
    for (const thing of this.things) if (!thing.gone && this.touches(thing)) this.meet(thing);
    if (this.x >= HOME) this.end("home");
  }

  private touches({ kind, x, y }: Thing): boolean {
    const reach = REACH[kind];
    return Math.abs(x - this.x) < HIM.x + reach.x && Math.abs(y - (this.y + 50)) < HIM.y + reach.y;
  }

  /** He runs into it. */
  meet(thing: Thing): void {
    if (thing.kind === "glowcap" || thing.kind === "heart") {
      thing.gone = true;
      if (thing.kind === "heart") this.addHeart();
      else this.caps += 1;
      this.tell({ what: "taken", thing });
    } else if (!this.shaken) {
      this.bump(thing);
    }
  }

  /** It hurts, and then nothing does for a moment. */
  private bump(thing: Thing): void {
    thing.gone = true;
    this.hearts -= 1;
    this.shaken = tuning.shakenOff;
    this.tell({ what: "bumped", thing });
    if (this.hearts <= 0) this.end("tired");
  }

  private end(how: "home" | "tired"): void {
    this.over = how;
    this.tell({ what: how });
  }
}
