/**
 * Scene view's handles in a Babylon.js game: arrows to move what is selected, rings to turn it, boxes
 * to size it (`handles.ts`). A thing can also be taken hold of itself and slid over the ground, and a
 * part of a UI over the picture. Only what Daichi can write (`host.writable`) moves; when a drag ends,
 * Daichi writes the values where the thing was made.
 */
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import {
  type CodeChange,
  type Editor,
  type EditorHost,
  madeBy,
  type Point,
  type Space,
  type Tool,
} from "@daichi/kit";
import { type Item, itemsOf, meshOf } from "../link/things";
import { fieldsOf, setField } from "../link/values";
import { Handles, KEYS, numbersOf, type Part, type PointerKind } from "./handles";

const LABELS = { move: "Move", rotate: "Rotate", scale: "Scale" };
const PARTS: Partial<Record<Tool, Part>> = {
  move: "move",
  rotate: "rotate",
  scale: "scale",
  rect: "scale",
};
/** How far (px) a press may wander and still be a click, as the kit counts it. */
const CLICK_SLOP = 4;

/** A place or a size in a UI, as Babylon.js gives it: `"20px"`. */
const PIXELS = /^-?[\d.]+px$/;

interface Drag {
  item: Item;
  part: Part;
  /** Its values when the drag began. */
  before: Record<string, unknown>;
  /** Held by itself, not by a handle: where the pointer was, and what it slides from. */
  held?: { at: Point; from: Vector3; over: Vector3 | undefined };
}

export class BabylonEditor implements Editor {
  private readonly host: EditorHost;
  private readonly scenes: () => Scene[];
  private readonly pick: (x: number, y: number) => string | undefined;
  private handles: Handles | undefined;
  private readonly closed = new AbortController();
  private part: Part | undefined = "move";
  private snap = 0;
  private space: Space = "world";
  private id: string | null = null;
  private drag: Drag | undefined;
  /** A press that may become a drag of the thing itself. */
  private press: { at: Point; id: string } | undefined;
  private drags = 0;

  /** `scenes`: what the picture shows. `pick`: the id of the thing at a point of it. */
  constructor(
    host: EditorHost,
    scenes: () => Scene[],
    pick: (x: number, y: number) => string | undefined,
  ) {
    this.host = host;
    this.scenes = scenes;
    this.pick = pick;
    const { signal } = this.closed;
    for (const type of ["pointerdown", "pointermove", "pointerup"] as const)
      host.surface().addEventListener(type, (e) => this.point(type, e), { signal });
  }

  select(id: string | null): void {
    this.id = id;
    const scene = this.item?.scene;
    if (scene === this.handles?.scene) return;
    this.handles?.close();
    this.handles = scene && new Handles(scene, () => this.follow());
    this.handles?.as(this.snap, this.space);
  }

  tool(tool: Tool, { snap = 0, space }: { snap?: number; space: Space }): void {
    this.part = PARTS[tool];
    this.snap = snap;
    this.space = space;
    this.handles?.as(snap, space);
  }

  close(): void {
    this.closed.abort();
    this.handles?.close();
  }

  private find(id: string | null): Item | undefined {
    return id === null
      ? undefined
      : this.scenes()
          .flatMap(itemsOf)
          .find((item) => item.id === id);
  }

  private get item(): Item | undefined {
    return this.find(this.id);
  }

  private get can(): readonly string[] {
    return this.host.writable(this.id ?? "") ?? [];
  }

  /** They go to the selected thing before each time they are drawn. */
  private follow(): void {
    const { item } = this;
    if (item && !this.drag) this.handles?.place(item);
    this.handles?.show(item && this.part, this.can);
  }

  // --- the pointer -----------------------------------------------------------------------------------

  private point(type: PointerKind, event: PointerEvent): void {
    if (type === "pointerdown" && event.button !== 0) return;
    const { left, top } = this.host.surface().getBoundingClientRect();
    const at = { x: event.clientX - left, y: event.clientY - top };
    const { item, part, handles } = this;
    const press = type === "pointerdown" && part === "move" ? this.pressed(at) : undefined;
    const itself = press?.id === this.id && handles?.atMiddle(at.x, at.y);
    const onHandle = (!itself && handles?.hear(type, event, at.x, at.y)) ?? false;
    if (type === "pointerdown") {
      this.host.surface().setPointerCapture(event.pointerId);
      if (onHandle && item && part) {
        // A press on a handle is no click on what is behind it.
        event.preventDefault();
        this.drag = { item, part, before: valuesOf(item) };
      } else this.press = press;
    }
    if (type === "pointermove") this.takeHold(at);
    if (this.drag && type !== "pointerdown") this.moved(this.drag, at, type === "pointerup");
    if (type === "pointerup") this.press = undefined;
    this.host.look();
  }

  /** What is there to take hold of: the selected thing if that is part of it. */
  private pressed(at: Point): { at: Point; id: string } | undefined {
    const id = this.pick(at.x, at.y);
    for (let up = this.find(id ?? null); up; up = this.find(up.parent ?? null))
      if (up.id === this.id) return { at, id: up.id };
    return id === undefined ? undefined : { at, id };
  }

  /** A press that wanders takes hold of the thing itself. */
  private takeHold({ x, y }: Point): void {
    const { press } = this;
    if (!press || this.drag || Math.hypot(x - press.at.x, y - press.at.y) <= CLICK_SLOP) return;
    if (press.id !== this.id) {
      this.select(press.id);
      this.host.select(press.id);
    }
    const { item, handles } = this;
    // Daichi looks in the code which values it can write: the drag waits until it knows.
    if (!item || !handles || !this.host.writable(item.id)) return;
    handles.place(item);
    const from = handles.position;
    const over = handles.slide(press.at.x, press.at.y, from);
    this.drag = { item, part: "move", before: valuesOf(item), held: { at: press.at, from, over } };
  }

  private moved(drag: Drag, at: Point, ended: boolean): void {
    const { item, part, before } = drag;
    const changes =
      item.kind === "control"
        ? this.alongPicture(drag, at)
        : this.inWorld(drag, at).filter(({ prop }) => prop in before);
    for (const { prop, after } of changes) setField(item, prop, after);
    if (!ended) return;
    this.drag = undefined;
    const site = madeBy(item.it);
    const changed = changes.filter((change) => change.after !== change.before);
    const group = `drag-${++this.drags}-${Date.now().toString(36)}`;
    if (site && changed.length > 0)
      this.host.code({ site, id: item.id, changes: changed, group, label: LABELS[part] });
  }

  private inWorld({ item, part, before, held }: Drag, at: Point): CodeChange[] {
    const { handles, can, snap } = this;
    if (!handles) return [];
    const to = held?.over && handles.slide(at.x, at.y, held.from);
    if (held && to) handles.moveTo(held.from, to.subtract(held.over as Vector3));
    const now = handles.read(item, part);
    const step = part !== "move" ? 0.01 : handles.pixel;
    return KEYS[part].map((prop, i) => {
      const was = (before[prop] as number | undefined) ?? 0;
      let by = (now[i] ?? was) - was;
      if (held && snap > 0) by = Math.round(by / snap) * snap;
      const after = can.includes(prop) && Math.abs(by) > step / 2 ? round(was + by, step) : was;
      return { prop, before: was, after };
    });
  }

  /** A part of a UI over the picture, by its `left` and `top`. */
  private alongPicture({ item, before, held }: Drag, { x, y }: Point): CodeChange[] {
    if (item.kind !== "control" || meshOf.has(item.ui) || !held) return [];
    const { width, height } = item.ui.getSize();
    const canvas = this.host.surface().getBoundingClientRect();
    const { idealRatio } = item.ui;
    const by = {
      left: ((x - held.at.x) * width) / canvas.width / idealRatio,
      top: ((y - held.at.y) * height) / canvas.height / idealRatio,
    };
    return Object.entries(by).flatMap(([prop, by]): CodeChange[] => {
      const was = before[prop];
      if (!this.can.includes(prop) || typeof was !== "string" || !PIXELS.test(was)) return [];
      return [{ prop, before: was, after: `${Math.round(Number.parseFloat(was) + by)}px` }];
    });
  }
}

const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(6));

const valuesOf = (item: Item) => ({
  ...numbersOf(item),
  ...Object.fromEntries(fieldsOf(item).map(({ key, value }) => [key, value])),
});
