/** What lies over the woods: the title, the numbers of a run, its end, and buttons for thumbs. */
import { Container, Graphics, Rectangle, Sprite, Text } from "pixi.js";
import type { Run } from "../run";
import { art, COLOR, letters } from "./art";

/** Always there for the screens, in their own px. */
const ROOM = 720;

/** A big round button, for a thumb. */
class Thumb extends Container {
  constructor(word: string, press: () => void, release: () => void = () => {}) {
    super({ label: word, eventMode: "static", alpha: 0.75 });
    this.addChild(
      new Graphics()
        .circle(0, 0, 74)
        .fill({ color: COLOR.night, alpha: 0.6 })
        .stroke({ color: COLOR.paper, width: 5 }),
      new Text({ text: word, style: { ...letters, fontSize: 32 }, anchor: 0.5 }),
    );
    this.on("pointerdown", (e) => {
      e.stopPropagation();
      press();
    });
    this.on("pointerup", release).on("pointerupoutside", release);
  }
}

class Title extends Container {
  constructor(touch: boolean) {
    super({ label: "title" });
    const name = new Text({
      text: "Grumble\nHome",
      style: {
        ...letters,
        fontSize: 108,
        fill: COLOR.glow,
        stroke: { color: COLOR.ink, width: 18, join: "round" },
        align: "center",
        lineHeight: 104,
      },
      anchor: 0.5,
      y: -110,
    });
    const says = new Text({
      text: "It is late, and he wants his bed.",
      style: { ...letters, fontSize: 32 },
      anchor: 0.5,
      y: 40,
    });
    const how = touch ? "Tap to set off" : "Space to jump  ·  X to stomp\n\nSpace to set off";
    const hint = new Text({
      text: how,
      style: { ...letters, fontSize: 30, align: "center", lineHeight: 28 },
      anchor: { x: 0.5, y: 0 },
      y: 80,
    });
    this.addChild(name, says, hint);
  }
}

/** A row of hearts, how many caps, and how far it still is. */
class Hud extends Container {
  private readonly hearts = new Container<Sprite>({ label: "hearts", x: 28, y: 26 });
  private readonly count = new Text({
    label: "caps",
    text: "0",
    style: { ...letters, fontSize: 44 },
    anchor: 0.5,
  });
  private readonly cap = new Sprite({ label: "cap", texture: art.glowcap, anchor: 0.5 });
  private readonly line = new Graphics({ label: "way" });
  private readonly dot = new Graphics({ label: "him" })
    .circle(0, 0, 12)
    .fill(COLOR.glow)
    .stroke({ color: COLOR.ink, width: 4 });
  private readonly home = new Sprite({ label: "home", texture: art.burrow, anchor: 0.5 });
  private long = 0;
  private caps = 0;
  private pulse = 0;

  constructor() {
    super({ label: "hud" });
    this.home.scale.set(0.16);
    this.addChild(this.hearts, this.cap, this.count, this.line, this.home, this.dot);
  }

  fit(width: number): void {
    this.cap.position.set(width - 130, 56);
    this.count.position.set(width - 62, 56);
    this.long = Math.min(420, width - 520);
    this.line.clear().roundRect(0, 50, this.long, 10, 5).fill({ color: COLOR.paper, alpha: 0.4 });
    this.line.x = (width - this.long) / 2;
    this.home.position.set(this.line.x + this.long + 30, 46);
  }

  update(seconds: number, run: Run): void {
    const { hearts, count, dot, line } = this;
    while (hearts.children.length < run.hearts) {
      const x = hearts.children.length * 58;
      hearts.addChild(new Sprite({ label: "heart", texture: art.heart, x, scale: 0.6 }));
    }
    hearts.children.forEach((heart, i) => {
      heart.visible = i < run.hearts;
    });
    if (run.caps > this.caps) this.pulse = 1;
    this.caps = run.caps;
    this.pulse = Math.max(0, this.pulse - seconds * 5);
    count.text = run.caps;
    count.scale.set(1 + this.pulse * 0.3);
    dot.position.set(line.x + this.long * run.way, 55);
  }
}

class Result extends Container {
  private readonly head = new Text({
    text: "",
    style: { ...letters, fontSize: 58 },
    anchor: 0.5,
    y: -140,
  });
  private readonly says = new Text({
    text: "",
    style: { ...letters, fontSize: 30, align: "center", lineHeight: 42 },
    anchor: 0.5,
    y: -34,
  });

  constructor(again: () => void) {
    super({ label: "result", eventMode: "passive" });
    const board = new Graphics({ label: "board" })
      .roundRect(-300, -210, 600, 420, 36)
      .fill({ color: COLOR.night, alpha: 0.9 })
      .stroke({ color: COLOR.paper, width: 6 });
    const button = new Container({
      label: "Again",
      y: 118,
      eventMode: "static",
      cursor: "pointer",
      hitArea: new Rectangle(-130, -44, 260, 88),
    });
    button.addChild(
      new Graphics()
        .roundRect(-130, -44, 260, 88, 30)
        .fill(COLOR.moss)
        .stroke({ color: COLOR.ink, width: 6 }),
      new Text({ text: "Again", style: { ...letters, fontSize: 40 }, anchor: 0.5 }),
    );
    button.on("pointerdown", (e) => {
      e.stopPropagation();
      again();
    });
    this.addChild(board, this.head, this.says, button);
  }

  show(run: Run): void {
    const home = run.over === "home";
    this.head.text = home ? "Home at last" : "He sits down";
    const caps = `${run.caps} glowcaps`;
    this.says.text = home
      ? `${caps} for the shelf,\nand ${run.hearts} of his hearts left.`
      : `${Math.floor(run.way * 100)}% of the way, ${caps}.\n"Five more minutes."`;
  }
}

export type Phase = "title" | "ready" | "run" | "result";

export class Screens extends Container {
  private readonly title: Title;
  private readonly hud = new Hud();
  private readonly result: Result;
  private readonly thumbs = new Container({ label: "thumbs" });
  private readonly ready = new Text({
    text: "Ready?",
    style: { ...letters, fontSize: 64 },
    anchor: 0.5,
  });
  private phase: Phase = "title";
  private age = 0;

  constructor(do_: { jump: () => void; letGo: () => void; stomp: () => void; again: () => void }) {
    super({ label: "screens" });
    const touch = matchMedia("(pointer: coarse)").matches;
    this.title = new Title(touch);
    this.result = new Result(do_.again);
    if (touch)
      this.thumbs.addChild(new Thumb("Stomp", do_.stomp), new Thumb("Jump", do_.jump, do_.letGo));
    this.addChild(this.hud, this.thumbs, this.ready, this.title, this.result);
  }

  get still(): boolean {
    return this.age >= 0.5;
  }

  /** Fills a screen of this size, in CSS pixels, but for what the phone covers. */
  fit(width: number, height: number, edge: { top: number; side: number; bottom: number }): void {
    const room = { width: width - 2 * edge.side, height: height - edge.top - edge.bottom };
    const scale = Math.min(1, Math.min(room.width, room.height) / ROOM);
    this.scale.set(scale);
    this.position.set(edge.side, edge.top);
    const [w, h] = [room.width / scale, room.height / scale];
    this.title.position.set(w / 2, h * 0.42);
    this.ready.position.set(w / 2, h * 0.36);
    // Beside his burrow, where there is room for both.
    this.result.position.set(w > 1100 ? w * 0.7 : w / 2, h / 2);
    this.hud.fit(w);
    const [stomp, jump] = this.thumbs.children;
    stomp?.position.set(110, h - 100);
    jump?.position.set(w - 110, h - 100);
  }

  show(phase: Phase, run: Run): void {
    this.phase = phase;
    this.age = 0;
    if (phase === "result") this.result.show(run);
  }

  update(seconds: number, run: Run): void {
    this.age += seconds;
    const there = Math.min(1, this.age / 0.4);
    const { title, hud, thumbs, ready, result, phase } = this;
    title.visible = phase === "title";
    hud.visible = phase !== "title";
    thumbs.visible = phase === "run" || phase === "ready";
    ready.visible = phase === "ready";
    result.visible = phase === "result";
    title.alpha = there;
    result.scale.set(0.7 + 0.3 * (1 - (1 - there) ** 3));
    result.alpha = there;
    hud.update(seconds, run);
  }
}
