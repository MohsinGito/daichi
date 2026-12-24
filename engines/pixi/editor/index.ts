/**
 * Scene view's handles in a PixiJS game: arrows to move the selected thing, a ring to turn it, arms
 * to size it, and a box whose corners and edges pull it. They are drawn in SVG over the picture, so
 * the game's own stage is left alone. What is the same in every engine is the kit's (`editing.ts`).
 *
 * A drag changes the thing itself; when it ends, Daichi writes the new values into the line that made
 * it. A value that isn't written there has no handle.
 */
import {
  type CodeChange,
  type Editor,
  type EditorHost,
  madeBy,
  type Point,
  type Space,
  type Tool,
} from "@daichi/kit";
import type { Renderer, Shown } from "../link/pixi";
import { readProp, setProp } from "../link/props";
import { scaleOf } from "../link/things";
import { along, angleBetween, between, minus, plus, round, snapped, times } from "./maths";

const RED = "#ff5a6e";
const GREEN = "#5ad97f";
const PALE = "#e8e4ef";
const BOX = "#8b7cf6";
/** CSS pixels. */
const ARM = 64;
const RING = 58;
/** How far a press may wander and still be a click. */
const SLOP = 4;
/** What a turn and a size snap to; a place snaps to the grid's step. */
const TURN = 15;
const SIZE = 0.05;
/** Lines of the grid, in the game's pixels. */
const GRID = 100;

/** What the values of a drag are called in the undo list. */
const LABELS: Record<Tool, string> = {
  hand: "",
  move: "Move",
  rotate: "Rotate",
  scale: "Scale",
  rect: "Resize",
};
/** What each tool may change. */
const KEYS: Record<Tool, string[]> = {
  hand: [],
  move: ["x", "y"],
  rotate: ["angle"],
  scale: ["scaleX", "scaleY"],
  rect: ["x", "y", "scaleX", "scaleY"],
};

/** Which way a handle pulls: 1 to the right or down, -1 the other way, 0 not at all. */
type Pull = readonly [x: number, y: number];

interface Drag {
  thing: Shown;
  pull: Pull;
  /** Along its own axes, not those of what it is in. */
  own: boolean;
  from: Point;
  /** The values it began with. */
  was: Record<string, number>;
  /** Its middle and its axes in the picture, as it began. */
  axes: Axes;
  moved: boolean;
}

/** A thing in the picture, in CSS pixels: where it stands, and what one pixel to each side is there. */
interface Axes {
  at: Point;
  x: Point;
  y: Point;
}

/** PixiJS keeps a turn in radians, so 15° comes back as 14.999999999999998. */
const value = (thing: Shown, key: string): number => round(Number(readProp(thing, key)));

const svg = (name: string, values: Record<string, string | number>, ...inside: Element[]) => {
  const made = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(values)) made.setAttribute(key, String(value));
  made.append(...inside);
  return made;
};

export class PixiEditor implements Editor {
  private readonly over = svg("svg", {
    width: "100%",
    height: "100%",
    style: "position:absolute;inset:0;overflow:visible;pointer-events:none;font:12px sans-serif",
  });
  private readonly drawn = { postrender: () => this.draw() };
  private readonly surface: HTMLElement;
  private id: string | null = null;
  private using: Tool = "move";
  private snap = 0;
  private space: Space = "world";
  private lines = false;
  private drag: Drag | undefined;
  private drags = 0;

  constructor(
    private readonly host: EditorHost,
    private readonly renderer: Renderer,
    private readonly find: (id: string) => Shown | undefined,
  ) {
    this.surface = host.surface();
    this.surface.append(this.over);
    this.surface.addEventListener("pointerdown", this.press);
    this.surface.addEventListener("pointermove", this.move);
    this.surface.addEventListener("pointerup", this.release);
    this.surface.addEventListener("pointercancel", this.release);
    this.surface.addEventListener("keydown", this.nudge);
    renderer.runners.postrender?.add(this.drawn);
  }

  select(id: string | null): void {
    this.id = id;
    this.draw();
  }

  tool(tool: Tool, { snap, space }: { snap?: number; space: Space }): void {
    this.using = tool;
    if (snap !== undefined) this.snap = snap;
    this.space = space;
    this.draw();
  }

  grid(show: boolean): void {
    this.lines = show;
    this.draw();
  }

  close(): void {
    this.renderer.runners.postrender?.remove(this.drawn);
    this.surface.removeEventListener("pointerdown", this.press);
    this.surface.removeEventListener("pointermove", this.move);
    this.surface.removeEventListener("pointerup", this.release);
    this.surface.removeEventListener("pointercancel", this.release);
    this.surface.removeEventListener("keydown", this.nudge);
    this.over.remove();
  }

  // --- where things are ----------------------------------------------------------------------------

  private get selected(): Shown | undefined {
    return this.id === null ? undefined : this.find(this.id);
  }

  /** Whether the code says it, so Daichi can write another. */
  private can(key: string): boolean {
    return this.id !== null && !!this.host.writable(this.id)?.includes(key);
  }

  /** A place in `inside` as it is in the picture. */
  private seen(inside: Shown, at: Point): Point {
    const by = scaleOf(this.renderer);
    const { x, y } = inside.toGlobal(at);
    return { x: x * by.x, y: y * by.y };
  }

  /** The axes a thing's values count along: those of what it is in, or with `own` its own. */
  private axes(thing: Shown, own: boolean): Axes | undefined {
    const { parent, position } = thing;
    if (!parent) return undefined;
    const at = this.seen(parent, position);
    const [inside, { x, y }] = own ? [thing, thing.pivot] : [parent, position];
    return {
      at,
      x: minus(this.seen(inside, { x: x + 1, y }), at),
      y: minus(this.seen(inside, { x, y: y + 1 }), at),
    };
  }

  /** The four corners of a thing, from the top left one round. */
  private corners(thing: Shown): Point[] {
    const { x, y, width, height } = thing.getLocalBounds();
    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ].map((corner) => this.seen(thing, corner));
  }

  // --- what is drawn -------------------------------------------------------------------------------

  private draw(): void {
    const { selected } = this;
    this.over.replaceChildren(...(this.lines ? this.net() : []));
    if (!selected) return;
    const corners = this.corners(selected);
    const points = corners.map(({ x, y }) => `${x},${y}`).join(" ");
    this.over.append(svg("polygon", { points, fill: "none", stroke: BOX, "stroke-width": 1.5 }));
    this.over.append(...this.handles(selected, corners));
    if (this.drag?.moved) this.over.append(this.readout(selected));
  }

  private net(): Element[] {
    const by = scaleOf(this.renderer);
    const { width, height } = this.renderer.screen;
    let d = "";
    for (let x = 0; x <= width; x += GRID) d += `M${x * by.x} 0V${height * by.y}`;
    for (let y = 0; y <= height; y += GRID) d += `M0 ${y * by.y}H${width * by.x}`;
    return [svg("path", { d, stroke: "#fff", "stroke-opacity": 0.18, fill: "none" })];
  }

  private handles(thing: Shown, corners: Point[]): Element[] {
    const { using } = this;
    const [across, down] = [this.can(KEYS[using][0] ?? ""), this.can(KEYS[using][1] ?? "")];
    if (using === "rect") return this.can("x") && this.can("y") ? this.pulls(corners) : [];
    if (using === "rotate") {
      const axes = across && this.axes(thing, false);
      if (!axes) return [];
      const ring = { cx: axes.at.x, cy: axes.at.y, r: RING, fill: "none" };
      return [this.handle([1, 0], "grab", svg("circle", { ...ring, stroke: PALE }))];
    }
    const axes = (across || down) && this.axes(thing, this.own(across && down));
    if (!axes) return [];
    const both = svg("rect", { x: axes.at.x - 6, y: axes.at.y - 6, width: 12, height: 12, rx: 2 });
    both.setAttribute("fill", PALE);
    return [
      ...(across ? [this.arm(axes.at, axes.x, [1, 0], RED)] : []),
      ...(down ? [this.arm(axes.at, axes.y, [0, 1], GREEN)] : []),
      ...(across && down ? [this.handle([1, 1], "move", both)] : []),
    ];
  }

  /** Sizes go along the thing's own axes; places too when the user wants that and both are free. */
  private own(both: boolean): boolean {
    return this.using === "scale" || (this.space === "local" && both);
  }

  private arm(at: Point, axis: Point, pull: Pull, color: string): Element {
    const tip = plus(at, times(axis, ARM / (Math.hypot(axis.x, axis.y) || 1)));
    const turn = (Math.atan2(axis.y, axis.x) * 180) / Math.PI;
    const line = { x1: at.x, y1: at.y, x2: tip.x, y2: tip.y, stroke: color, "stroke-width": 2 };
    const head = this.using === "scale" ? "M-5-5H5V5H-5Z" : "M-2-6L11 0L-2 6Z";
    const transform = `translate(${tip.x} ${tip.y}) rotate(${turn})`;
    return this.handle(
      pull,
      "move",
      svg("line", line),
      svg("path", { d: head, fill: color, stroke: "none", transform }),
    );
  }

  /** The handles of a box: the corners, and the middles of the edges. */
  private pulls(corners: Point[]): Element[] {
    const sides: Pull[] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const none: Pull = [0, 0];
    const [across, down] = [this.can("scaleX"), this.can("scaleY")];
    const spots = corners.flatMap((corner, i) => {
      const next = corners[(i + 1) % 4] ?? corner;
      const [side, other] = [sides[i] ?? none, sides[(i + 1) % 4] ?? none];
      const edge: Pull = [(side[0] + other[0]) / 2, (side[1] + other[1]) / 2];
      return [
        { at: corner, pull: side },
        { at: times(plus(corner, next), 0.5), pull: edge },
      ];
    });
    return spots
      .filter(({ pull }) => (!pull[0] || across) && (!pull[1] || down))
      .map(({ at, pull }) => {
        const spot = { x: at.x - 4, y: at.y - 4, width: 8, height: 8, fill: "#fff", stroke: BOX };
        return this.handle(pull, "crosshair", svg("rect", spot));
      });
  }

  /** Shapes to take hold of, with room for a finger around them. */
  private handle(pull: Pull, cursor: string, ...shapes: Element[]): Element {
    const room = shapes.map((shape) => {
      const wide = shape.cloneNode() as Element;
      wide.setAttribute("stroke", "transparent");
      wide.setAttribute("stroke-width", "14");
      return wide;
    });
    const style = `cursor:${cursor};pointer-events:all`;
    const hold = shapes[0]?.getAttribute("fill") === "none" ? "pointer-events:stroke" : "";
    return svg("g", { "data-pull": pull.join(), style: `${style};${hold}` }, ...room, ...shapes);
  }

  private readout(thing: Shown): Element {
    const at = this.drag?.axes.at ?? { x: 0, y: 0 };
    const values = KEYS[this.using].filter((key) => this.can(key));
    const text = svg("text", {
      x: at.x + 14,
      y: at.y - 14,
      fill: "#fff",
      stroke: "#000",
      "stroke-width": 3,
      "paint-order": "stroke",
    });
    text.textContent = values
      .map((key) => `${key} ${value(thing, key)}${key === "angle" ? "°" : ""}`)
      .join("  ");
    return text;
  }

  // --- a drag --------------------------------------------------------------------------------------

  private readonly press = (e: PointerEvent): void => {
    const { selected, using } = this;
    if (e.button !== 0 || !selected || using === "hand") return;
    const from = this.at(e);
    const handle = (e.target as Element).closest<SVGElement>("[data-pull]");
    // The thing itself moves too, wherever it is taken; a click there still selects.
    const free = using === "move" && (this.can("x") || this.can("y"));
    if (!handle && !(free && between(this.corners(selected), from))) return;
    if (handle) e.preventDefault();
    const [x = 1, y = 1] = handle?.dataset.pull?.split(",").map(Number) ?? [];
    const one = x !== y && this.can("x") && this.can("y");
    const own = using === "rect" || this.own(one);
    const axes = this.axes(selected, own);
    if (!axes) return;
    this.surface.setPointerCapture(e.pointerId);
    const was = this.values(selected);
    this.drag = { thing: selected, pull: [x, y], own, from, was, axes, moved: false };
  };

  private readonly move = (e: PointerEvent): void => {
    const { drag } = this;
    if (!drag) return;
    const to = this.at(e);
    drag.moved ||= Math.hypot(to.x - drag.from.x, to.y - drag.from.y) > SLOP;
    if (!drag.moved) return;
    this.pull(drag, to, e.shiftKey);
    this.host.look();
  };

  private readonly release = (e: PointerEvent): void => {
    const { drag } = this;
    this.drag = undefined;
    if (!drag?.moved) return;
    if (e.type === "pointercancel") {
      for (const [key, value] of Object.entries(drag.was)) setProp(drag.thing, key, value);
      this.host.look();
    } else this.write(drag.thing, drag.was);
  };

  private readonly nudge = (e: KeyboardEvent): void => {
    const { selected } = this;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = by[e.key as keyof typeof by];
    if (!step || !selected || this.using !== "move") return;
    e.preventDefault();
    const was = this.values(selected);
    const far = e.shiftKey ? 10 : 1;
    this.set(selected, "x", (was.x ?? 0) + (step[0] ?? 0) * far);
    this.set(selected, "y", (was.y ?? 0) + (step[1] ?? 0) * far);
    this.write(selected, was);
  };

  /** Where the pointer is in the picture. */
  private at(e: PointerEvent): Point {
    const { left, top } = this.surface.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }

  private values(thing: Shown): Record<string, number> {
    const keys = [...KEYS.rect, ...KEYS.rotate];
    return Object.fromEntries(keys.map((key) => [key, value(thing, key)]));
  }

  private set(thing: Shown, key: string, value: number): void {
    if (this.can(key)) setProp(thing, key, round(value));
  }

  /** Changes the values the way the pointer went since the press. */
  private pull({ thing, pull, own, from, was, axes }: Drag, to: Point, free: boolean): void {
    const went = minus(to, from);
    const { x = 0, y = 0, angle = 0, scaleX = 1, scaleY = 1 } = was;
    const step = free ? 0 : this.snap;
    if (this.using === "rotate") {
      const turned = angle + angleBetween(minus(from, axes.at), minus(to, axes.at));
      this.set(thing, "angle", snapped(turned, step && TURN));
      return;
    }
    // How far that is along the thing's axes, in its own pixels.
    const by = along(went, axes);
    if (this.using === "move") {
      const [dx, dy] = [by.x * pull[0], by.y * pull[1]];
      const plain = own && this.axes(thing, false);
      if (plain) {
        // One of its own axes: both its values change.
        const moved = along(plus(times(axes.x, dx), times(axes.y, dy)), plain);
        this.set(thing, "x", x + moved.x);
        this.set(thing, "y", y + moved.y);
      } else {
        if (pull[0]) this.set(thing, "x", snapped(x + dx, step));
        if (pull[1]) this.set(thing, "y", snapped(y + dy, step));
      }
      return;
    }
    const box = thing.getLocalBounds();
    if (this.using === "scale") {
      const reach = along(minus(from, axes.at), axes);
      const far = pull[0] && pull[1] ? 1 + (went.x - went.y) / ARM : undefined;
      const grown = (now: number, start: number) => far ?? (start ? (start + now) / start : 1);
      if (pull[0]) this.set(thing, "scaleX", snapped(scaleX * grown(by.x, reach.x), step && SIZE));
      if (pull[1]) this.set(thing, "scaleY", snapped(scaleY * grown(by.y, reach.y), step && SIZE));
      return;
    }
    // The edge across from the handle stays where it is.
    const [w, h] = [box.width, box.height];
    const sized = (scale: number, way: number, size: number) => {
      const now = snapped(scale * (1 + way / size), step && SIZE);
      // Never through itself to the other side.
      return scale < 0 ? Math.min(-SIZE, now) : Math.max(SIZE, now);
    };
    const wide = pull[0] ? sized(scaleX, by.x * pull[0], w) : scaleX;
    const high = pull[1] ? sized(scaleY, by.y * pull[1], h) : scaleY;
    const still = {
      x: (pull[0] > 0 ? box.x : box.x + w) - thing.pivot.x,
      y: (pull[1] > 0 ? box.y : box.y + h) - thing.pivot.y,
    };
    const turn = (angle * Math.PI) / 180;
    const [sx, sy] = [still.x * (scaleX - wide), still.y * (scaleY - high)];
    if (pull[0]) this.set(thing, "scaleX", wide);
    if (pull[1]) this.set(thing, "scaleY", high);
    this.set(thing, "x", x + sx * Math.cos(turn) - sy * Math.sin(turn));
    this.set(thing, "y", y + sx * Math.sin(turn) + sy * Math.cos(turn));
  }

  /** Hands what changed since `was` to Daichi, as one step to undo. */
  private write(thing: Shown, was: Record<string, number>): void {
    const site = madeBy(thing);
    const { id, using } = this;
    if (!site || !id) return;
    const changes: CodeChange[] = KEYS[using].flatMap((prop) => {
      const [before = 0, after] = [was[prop], value(thing, prop)];
      return this.can(prop) && before !== after ? [{ prop, before, after }] : [];
    });
    if (!changes.length) return;
    this.drags += 1;
    const group = `drag-${this.drags}-${Date.now().toString(36)}`;
    this.host.code({ site, id, changes, group, label: LABELS[using] });
  }
}
