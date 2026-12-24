/**
 * Scene view's handles in a Godot game: arrows to move the selected node, a ring to turn it, boxes
 * to size it, its edges and corners; and for a scene shown alone the way around in it. Godot says
 * where they are in the picture and changes the node (`host/handles.gd`); here they are drawn, over
 * the canvas, and held.
 */
import type { CodeChange, Editor, EditorHost, Point, Space, Tool } from "@daichi/kit";
import type { Json } from "@daichi/runtime/content/json";

type At = [number, number];

/** What `handles.gd` says of a node, in the canvas's own pixels. */
interface Shape {
  /** Its place in the scene file; "" for one that code made. */
  site: string;
  name: string;
  at: At;
  /** Where the arm of each axis ends. */
  arms: At[];
  /** To turn it around each axis, in 3D. */
  rings: At[][];
  /** Its corners, in 2D: from the first one around. */
  box: At[];
}

type Dragged = Exclude<Tool, "hand">;
/** A node's values each tool changes; with none of them in its file there is nothing to hold. */
const CHANGES: Record<Dragged, RegExp> = {
  move: /^[xyz]$/,
  rotate: /^rotation/,
  scale: /^scale/,
  rect: /^(?:size|scale)/,
};
const SAYS: Record<Dragged, string> = {
  move: "Move",
  rotate: "Turn",
  scale: "Scale",
  rect: "Resize",
};

const COLORS = { x: "#ff5a6e", y: "#5ad97f", z: "#4f9dff" } as const;
const AXES = ["x", "y", "z"] as const;
const CENTRE = "#e8e4ef";
const ACTIVE = "#ffd34d";
const SELECTED = "#8b7cf6";
/** In the page's pixels: an arm, a handle, and how far a press may wander and still be a click. */
const ARM = 80;
const HANDLE = 9;
const CLICK_SLOP = 4;
const GRID = 8;

const SVG = "http://www.w3.org/2000/svg";

interface Drag {
  tool: Dragged;
  axis: string;
  from: Point;
  shape: Shape;
  id: string;
  /** The node is held itself: a click until it wanders. */
  waits: boolean;
}

export interface Asks {
  ask<T>(what: string, ...given: unknown[]): T;
  /** So many of the canvas's pixels are one of the page's. */
  sharpness(): number;
  /** The page shows one scene, and not the game. */
  alone: boolean;
}

export class GodotEditor implements Editor {
  private readonly host: EditorHost;
  private readonly godot: Asks;
  private readonly svg = document.createElementNS(SVG, "svg");
  private readonly surface: HTMLElement;
  private readonly stop = new AbortController();
  private id: string | null = null;
  private now: Tool = "move";
  private space: Space = "world";
  private snap = GRID;
  private shape: Shape | undefined;
  private screen: [number, number, number, number] | undefined;
  private held: Drag | undefined;
  /** The user moves the picture: the place it was at last. */
  private from: (Point & { turns: boolean }) | undefined;

  constructor(host: EditorHost, godot: Asks) {
    this.host = host;
    this.godot = godot;
    this.surface = host.surface();
    this.svg.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;overflow:hidden;font:11px system-ui,sans-serif";
    this.surface.append(this.svg);
    const { signal } = this.stop;
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      run: (e: HTMLElementEventMap[K]) => void,
    ) => this.surface.addEventListener(type, run, { signal, passive: false });
    on("pointerdown", (e) => this.press(e));
    on("pointermove", (e) => this.drag(e));
    on("pointerup", () => this.release());
    on("pointercancel", () => this.release());
    if (godot.alone)
      on("wheel", (e) => {
        e.preventDefault();
        this.move({ zoom: Math.exp(-e.deltaY * 0.0015), at: this.inGodot(this.at(e)) });
      });
    this.refresh();
  }

  select(id: string | null): void {
    this.id = id;
    this.refresh();
  }

  tool(tool: Tool, { snap, space }: { snap?: number; space: Space }): void {
    this.now = tool;
    this.space = space;
    if (snap !== undefined) this.snap = snap;
    this.surface.style.cursor = tool === "hand" ? "grab" : "";
    this.refresh();
  }

  grid(show: boolean): void {
    if (this.godot.alone) this.godot.ask("grid", show);
  }

  focus(id: string): void {
    if (this.godot.alone) this.godot.ask("focus", id);
    this.refresh();
  }

  close(): void {
    this.stop.abort();
    this.svg.remove();
  }

  /** Something may be somewhere else now. */
  refresh(): void {
    const { ask, alone } = this.godot;
    const by = this.godot.sharpness();
    this.shape = this.id
      ? (ask<Shape | null>("shape", this.id, this.space === "local", ARM * by) ?? undefined)
      : undefined;
    this.screen = alone ? (ask<typeof this.screen | null>("screen") ?? undefined) : undefined;
    this.draw();
  }

  // --- drawing -----------------------------------------------------------------------------------

  private draw(): void {
    const { shape, screen } = this;
    const by = this.godot.sharpness();
    const out: string[] = [];
    if (screen) {
      const [x, y, w, h] = screen.map((v) => v / by);
      out.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-opacity=".35"/>`,
      );
    }
    if (shape) {
      const p = ([x, y]: At): At => [x / by, y / by];
      const points = (all: At[]) => all.map((at) => p(at).join()).join(" ");
      if (shape.box.length > 0)
        out.push(`<polygon points="${points(shape.box)}" fill="none" stroke="${SELECTED}"/>`);
      const tool = this.can();
      if (tool) out.push(this.handles(tool, shape, p));
      else out.push(dot(p(shape.at), SELECTED));
    }
    this.svg.innerHTML = out.join("");
  }

  private handles(tool: Dragged, shape: Shape, p: (at: At) => At): string {
    const at = p(shape.at);
    const paint = (axis: string, color: string) => (this.held?.axis === axis ? ACTIVE : color);
    if (tool === "rect" && shape.box.length === 4) return corners(shape.box.map(p), paint);
    if (tool === "rotate") {
      if (shape.rings.length === 0)
        return `${hold("z")}${line(`circle cx="${at[0]}" cy="${at[1]}" r="${ARM * 0.8}"`, paint("z", COLORS.z))}</g>${dot(at, CENTRE)}`;
      return shape.rings
        .map((ring, i) => {
          const axis = AXES[i] ?? "x";
          const path = ring.map((point) => p(point).join()).join(" ");
          return `${hold(axis)}${line(`polyline points="${path}"`, paint(axis, COLORS[axis]))}</g>`;
        })
        .join("");
    }
    const arms = shape.arms.map((arm, i) => {
      const axis = AXES[i] ?? "x";
      const [x, y] = p(arm);
      const color = paint(axis, COLORS[axis]);
      const angle = (Math.atan2(y - at[1], x - at[0]) * 180) / Math.PI;
      const end =
        tool === "move"
          ? `<path d="M10 0L-4 -5.5L-4 5.5Z" fill="${color}" transform="translate(${x} ${y}) rotate(${angle})"/>`
          : square([x, y], color);
      return `${hold(axis)}${line(`path d="M${at.join()}L${x},${y}"`, color)}${end}</g>`;
    });
    return `${arms.join("")}${hold("")}${square(at, paint("", CENTRE))}</g>`;
  }

  /** The tool, when the user can change with it what is selected. */
  private can(): Dragged | undefined {
    const { id, now } = this;
    if (now === "hand" || !id) return undefined;
    return this.host.writable(id)?.some((key) => CHANGES[now].test(key)) ? now : undefined;
  }

  // --- what the user does ------------------------------------------------------------------------

  private press(e: PointerEvent): void {
    const { shape, id } = this;
    const from = this.at(e);
    if (this.godot.alone && (e.button !== 0 || this.now === "hand")) {
      // Right turns a 3D scene; the hand, the wheel's button and Shift move the picture.
      this.from = { ...from, turns: e.button === 2 && !e.shiftKey };
      this.surface.setPointerCapture(e.pointerId);
      if (e.button === 0) e.preventDefault();
      return;
    }
    const tool = this.can();
    if (e.button !== 0 || !shape || !id || !tool) return;
    const held = (e.target as Element).closest?.("[data-axis]");
    if (held) e.preventDefault();
    else if (tool !== "move" || !isInside(this.inGodot(from), shape.box)) return;
    this.surface.setPointerCapture(e.pointerId);
    const axis = held?.getAttribute("data-axis") ?? "";
    this.held = { tool, axis, from, shape, id, waits: !held };
    if (held) this.grab();
  }

  private grab(): void {
    if (!this.held) return;
    const { id, tool, axis, from } = this.held;
    this.godot.ask("grab", id, tool, axis, this.space === "local", ...this.inGodot(from));
  }

  private drag(e: PointerEvent): void {
    const at = this.at(e);
    if (this.from) {
      const by = this.inGodot({ x: at.x - this.from.x, y: at.y - this.from.y });
      this.move(this.from.turns ? { turn: by } : { pan: by });
      this.from = { ...at, turns: this.from.turns };
      return;
    }
    const { held } = this;
    if (!held) return;
    if (held.waits) {
      if (Math.hypot(at.x - held.from.x, at.y - held.from.y) <= CLICK_SLOP) return;
      held.waits = false;
      this.grab();
    }
    this.godot.ask("drag", ...this.inGodot(at), e.shiftKey ? 0 : this.snap);
    this.host.look();
    this.refresh();
  }

  private release(): void {
    this.from = undefined;
    const { held } = this;
    this.held = undefined;
    if (!held || held.waits) return;
    const changes = this.godot
      .ask<[string, Json, Json][]>("drop")
      .map(([prop, before, after]): CodeChange => ({ prop, before, after }));
    if (changes.length > 0)
      this.host.code({
        site: held.shape.site,
        id: held.id,
        changes,
        group: `drag-${Date.now().toString(36)}`,
        label: `${SAYS[held.tool]} ${held.shape.name}`,
      });
    this.refresh();
  }

  private move(by: { pan?: At; turn?: At; zoom?: number; at?: At }): void {
    this.godot.ask("move", by);
    this.host.look();
    this.refresh();
  }

  private at(e: MouseEvent): Point {
    const { left, top } = this.surface.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }

  private inGodot({ x, y }: Point): At {
    const by = this.godot.sharpness();
    return [x * by, y * by];
  }
}

const hold = (axis: string) => `<g data-axis="${axis}" style="cursor:pointer">`;
/** A line, on a wider one that nobody sees and that is easier to hold. */
const line = (shape: string, color: string) =>
  `<${shape} fill="none" stroke="transparent" stroke-width="14" pointer-events="stroke"/><${shape} fill="none" stroke="${color}" stroke-width="2.5" style="filter:drop-shadow(0 0 1px #000a)"/>`;
const dot = ([x, y]: At, color: string) => `<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`;
const square = ([x, y]: At, color: string) =>
  `<rect x="${x - HANDLE / 2}" y="${y - HANDLE / 2}" width="${HANDLE}" height="${HANDLE}" rx="1.5" fill="${color}" stroke="#0008"/>`;

/** A handle on each corner and edge: `-1,1` is the lower left one. */
function corners(box: At[], paint: (axis: string, color: string) => string): string {
  const [a, b, c, d] = box as [At, At, At, At];
  const between = (p: At, q: At): At => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const all: [string, At][] = [
    ["-1,-1", a],
    ["0,-1", between(a, b)],
    ["1,-1", b],
    ["1,0", between(b, c)],
    ["1,1", c],
    ["0,1", between(c, d)],
    ["-1,1", d],
    ["-1,0", between(d, a)],
  ];
  return all.map(([axis, at]) => `${hold(axis)}${square(at, paint(axis, CENTRE))}</g>`).join("");
}

/** Whether a point is inside four corners. */
function isInside([x, y]: At, box: At[]): boolean {
  let side = 0;
  return (
    box.length > 0 &&
    box.every(([ax, ay], i) => {
      const [bx, by] = box[(i + 1) % box.length] as At;
      const cross = Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
      const same = side === 0 || cross === 0 || cross === side;
      side ||= cross;
      return same;
    })
  );
}
