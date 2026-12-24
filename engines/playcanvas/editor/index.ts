/**
 * Scene view's handles in a PlayCanvas game: the engine's own gizmos (`handles.ts`), arrows to move
 * what is selected, rings to turn it, boxes to size it. A part of the user interface is taken hold of
 * itself and slid over the picture. Only what Daichi can write (`host.writable`) moves; when a drag
 * ends, Daichi writes the values where the entity was made.
 */
import type { CodeChange, Editor, EditorHost, Point, Space, Tool } from "@daichi/kit";
import { madeBy } from "@daichi/kit";
import type { AppBase, Entity } from "playcanvas";
import { Picture } from "../link/picture";
import { byId, idOf } from "../link/things";
import { fieldsOf, setField } from "../link/values";
import { Handles, KEYS, type Part } from "./handles";

const LABELS = { move: "Move", rotate: "Rotate", scale: "Scale" };
const PARTS: Partial<Record<Tool, Part>> = {
  move: "move",
  rotate: "rotate",
  scale: "scale",
  rect: "scale",
};
/** How far (px) a press may wander and still be a click, as the kit counts it. */
const CLICK_SLOP = 4;

const isFlat = (entity: Entity | undefined) =>
  entity?.element?.screen?.screen?.screenSpace === true;

const numbersOf = (entity: Entity): Record<string, number> =>
  Object.fromEntries(
    fieldsOf(entity).flatMap(({ key, value }) => (typeof value === "number" ? [[key, value]] : [])),
  );

const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(6));

export class PlayCanvasEditor implements Editor {
  private readonly host: EditorHost;
  private readonly app: AppBase;
  private readonly handles: Handles;
  private readonly closed = new AbortController();
  private part: Part | undefined = "move";
  private id: string | null = null;
  /** A press on the user interface: it may become a drag. */
  private press: { at: Point; entity: Entity } | undefined;
  /** What is being dragged, and its numbers when that began. */
  private drag: { entity: Entity; before: Record<string, number> } | undefined;
  private drags = 0;

  constructor(host: EditorHost, app: AppBase) {
    this.host = host;
    this.app = app;
    this.handles = new Handles(app, host.surface(), {
      before: () => this.follow(),
      start: () => {
        const { entity } = this;
        if (entity) this.drag = { entity, before: numbersOf(entity) };
      },
      end: () => this.dropped(),
    });
    const { signal } = this.closed;
    const on = (type: "pointerdown" | "pointermove" | "pointerup", run: (at: Point) => void) =>
      host.surface().addEventListener(
        type,
        (e) => {
          if (type === "pointermove" || e.button === 0) run({ x: e.offsetX, y: e.offsetY });
          host.look();
        },
        { signal },
      );
    on("pointerdown", (at) => this.pressed(at));
    on("pointermove", (at) => this.slid(at));
    on("pointerup", () => this.released());
  }

  select(id: string | null): void {
    this.id = id;
  }

  tool(tool: Tool, { snap = 0, space }: { snap?: number; space: Space }): void {
    this.part = PARTS[tool];
    this.handles.as(snap, space);
  }

  close(): void {
    this.closed.abort();
    this.handles.close();
  }

  private get entity(): Entity | undefined {
    return this.id === null ? undefined : byId(this.app).get(this.id);
  }

  private get can(): readonly string[] {
    return this.host.writable(this.id ?? "") ?? [];
  }

  /** The handles go to the selected entity before each time they are drawn. */
  private follow(): void {
    const { entity } = this;
    const camera = entity && !isFlat(entity) && !entity.screen?.screenSpace;
    this.handles.show(camera ? entity : undefined, this.part, this.can);
  }

  // --- a drag that ended ---------------------------------------------------------------------------

  private dropped(): void {
    const { drag, part } = this;
    this.drag = undefined;
    if (!drag || !part) return;
    const { entity, before } = drag;
    const now = numbersOf(entity);
    const step = { move: this.handles.pixel(entity), rotate: 0.1, scale: 0.01 }[part];
    this.write(
      entity,
      KEYS[part].map((prop) => {
        const [was = 0, is = 0] = [before[prop], now[prop]];
        const moved = this.can.includes(prop) && Math.abs(is - was) > step / 2;
        return { prop, before: was, after: moved ? round(is, step) : was };
      }),
      LABELS[part],
    );
  }

  /** Shows the values as they are written, and has them written. */
  private write(entity: Entity, all: CodeChange[], label: string): void {
    for (const { prop, after } of all) setField(entity, prop, after);
    const changes = all.filter(({ before, after }) => before !== after);
    const [id, site] = [idOf(entity), madeBy(entity)];
    const group = `drag-${++this.drags}-${Date.now().toString(36)}`;
    if (id && site && changes.length > 0) this.host.code({ site, id, changes, group, label });
  }

  // --- the user interface --------------------------------------------------------------------------

  private pressed({ x, y }: Point): void {
    if (this.part !== "move" || this.handles.held) return;
    let up = new Picture(this.app).onScreen(x, y);
    const { entity } = this;
    // The selected one, if what is there is part of it.
    for (let it = up; it; it = it.parent as Entity | undefined) if (it === entity) up = it;
    if (up) this.press = { at: { x, y }, entity: up };
  }

  private slid({ x, y }: Point): void {
    const { press } = this;
    if (!press) return;
    const [dx, dy] = [x - press.at.x, y - press.at.y];
    const { entity } = press;
    if (!this.drag) {
      if (Math.hypot(dx, dy) <= CLICK_SLOP) return;
      const id = idOf(entity) ?? null;
      if (id !== this.id) {
        this.select(id);
        this.host.select(id);
      }
      // Daichi looks in the code which values it can write: the drag waits until it knows.
      if (!this.host.writable(id ?? "")) return;
      this.drag = { entity, before: numbersOf(entity) };
    }
    const { x: left = 0, y: up = 0 } = this.drag.before;
    const { width, canvas } = this.app.graphicsDevice;
    const share = width / canvas.clientWidth / (entity.element?.screen?.screen?.scale ?? 1);
    if (this.can.includes("x")) setField(entity, "x", Math.round(left + dx * share));
    if (this.can.includes("y")) setField(entity, "y", Math.round(up - dy * share));
  }

  private released(): void {
    const { press, drag } = this;
    this.press = undefined;
    if (!press || !drag) return;
    this.drag = undefined;
    const now = numbersOf(drag.entity);
    this.write(
      drag.entity,
      ["x", "y"].map((prop) => ({
        prop,
        before: drag.before[prop] ?? 0,
        after: now[prop] ?? 0,
      })),
      LABELS.move,
    );
  }
}
