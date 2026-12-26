import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture";
import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { Course, type Plan, type Start } from "./course";
import type { Input } from "./input";
import { plans } from "./plans";
import type { Sounds } from "./sounds";
import { Hud } from "./ui/hud";
import { PausePanel, ResultPanel } from "./ui/panel";
import { fit, type Screen } from "./ui/style";
import { Title } from "./ui/title";

/** The best of all times one rolled a course. */
export interface Best {
  seconds: number;
  stars: number;
}

export interface Result extends Best {
  name: string;
  par: number;
  taken: number;
  total: number;
  /** Whether another course comes after it. */
  next: boolean;
}

type Place = "title" | "play" | "paused" | "result";

const BEST = "gem-roller.best";
/** How long (s) one sees the marble go into the gate before the result. */
const ARRIVAL = 1.2;

/** Where the player is: the title, a course, its result. */
export class Game {
  place: Place = "title";
  course!: Course;
  private ui!: AdvancedDynamicTexture;
  private screen: Screen | undefined;
  private hud: Hud | undefined;
  private readonly bests: Record<string, Best> = JSON.parse(localStorage.getItem(BEST) ?? "{}");
  private seconds = 0;
  /** Runs once the marble is in the gate. */
  private arrival: number | undefined;

  constructor(
    private readonly engine: AbstractEngine,
    private readonly havok: HavokPhysicsWithBindings,
    private readonly input: Input,
    readonly sounds: Sounds,
  ) {
    this.title();
  }

  title(): void {
    this.enter("title", plans[0] as Plan);
    this.seconds = 0;
    this.course.passBy(0);
    this.show(new Title(this.ui, this));
  }

  play(id: string, start?: Start): void {
    const plan = plans.find((plan) => plan.id === id);
    if (!plan) throw new Error(`No course "${id}": ${plans.map((plan) => plan.id).join(", ")}`);
    this.enter("play", plan, start);
    this.hud = new Hud(this.ui, this.course, this.input, () => this.pause());
    this.screen = this.hud;
  }

  again(): void {
    this.play(this.course.plan.id);
  }

  next(): void {
    const next = plans[plans.indexOf(this.course.plan) + 1];
    if (next) this.play(next.id);
    else this.title();
  }

  pause(): void {
    if (this.place !== "play" || this.course.done) return;
    this.place = "paused";
    this.stand(true);
    this.show(new PausePanel(this.ui, this));
  }

  resume(): void {
    this.place = "play";
    this.stand(false);
    this.show(this.hud as Hud);
  }

  /** The course is over: its stars, and the best time when this was one. */
  finish(): void {
    const { plan, seconds, taken, total } = this.course;
    this.course.done = true;
    this.arrival = undefined;
    const stars = 1 + Number(taken === total) + Number(seconds <= plan.par);
    const best = this.bests[plan.id];
    this.bests[plan.id] = {
      seconds: Math.min(seconds, best?.seconds ?? seconds),
      stars: Math.max(stars, best?.stars ?? 0),
    };
    localStorage.setItem(BEST, JSON.stringify(this.bests));
    this.place = "result";
    const next = plan !== plans.at(-1);
    const { name, par } = plan;
    this.show(new ResultPanel(this.ui, this, { name, par, seconds, stars, taken, total, next }));
  }

  best(id: string): Best | undefined {
    return this.bests[id];
  }

  /** Once for each picture; `dt` in seconds. */
  update(dt: number): void {
    const { input, course } = this;
    this.seconds += dt;
    if (this.place === "title") course.passBy(this.seconds);
    if (this.place === "play" || this.place === "result") course.update(dt);
    this.screen?.update?.(dt);
    if (this.arrival !== undefined) {
      this.arrival -= dt;
      if (this.arrival <= 0) this.finish();
    }
    if (input.take("leave")) this.leave();
    else if (this.place !== "play" && input.take("jump")) this.confirm();
  }

  resize(): void {
    fit(this.ui);
    if (this.place === "title") this.title();
  }

  /** Whether nothing moves by itself: the world waits for the player. */
  get still(): boolean {
    if (this.screen instanceof ResultPanel) return this.screen.still;
    return this.place !== "play" || this.course.still;
  }

  /** What Daichi shows of the running game. */
  state() {
    const { plan, seconds, taken, total, falls } = this.course;
    return { place: this.place, course: plan.id, seconds, gems: taken, total, falls };
  }

  private leave(): void {
    if (this.place === "play") this.pause();
    else if (this.place === "paused") this.resume();
    else this.title();
  }

  /** Space where there is no marble to jump with. */
  private confirm(): void {
    if (this.place === "title")
      this.play((plans.find((p) => !this.best(p.id)) ?? plans[0])?.id ?? "");
    else if (this.place === "paused") this.resume();
    else this.next();
  }

  /** Another course, in a scene of its own. */
  private enter(place: Place, plan: Plan, start?: Start): void {
    const old = this.course as Course | undefined;
    this.course = new Course(this.engine, this.havok, plan, this.input, this.sounds, start);
    old?.dispose();
    this.input.letGo();
    this.place = place;
    this.hud = undefined;
    this.arrival = undefined;
    this.course.onNews = (news) => {
      if (news === "flag") this.hud?.say("Flag reached!");
      if (news === "fell") this.hud?.say("Oops!");
      if (news === "done") this.arrival = ARRIVAL;
    };
    this.ui = AdvancedDynamicTexture.CreateFullscreenUI("UI", true, this.course.scene);
    fit(this.ui);
    this.screen = undefined;
    // Nothing falls and nobody rolls behind the title.
    this.stand(place === "title");
  }

  private stand(still: boolean): void {
    this.course.scene.physicsEnabled = !still;
    this.course.scene.animationsEnabled = !still;
  }

  private show(screen: Screen): void {
    if (this.place !== "title") this.sounds.play("tap");
    if (this.screen !== this.hud) this.screen?.root.dispose();
    this.screen = screen;
    if (this.hud) this.hud.root.isVisible = this.place !== "result";
  }
}
