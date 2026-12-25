/**
 * Scene view in the page: what is the same for every engine's editor. The surface over the picture,
 * clicking, the keys, one undo step for each drag, and the way of an edit into the file. The handles
 * and what they do are the engine's (`Hooks.editor`).
 */
import type { Json } from "@daichi/runtime/content/json";
import type { PatchOp } from "@daichi/runtime/content/patch";
import { clock } from "./head";
import type { Edit, Editor, EditorHost, Point } from "./hooks";
import type { Link } from "./link";
import type { Look } from "./look";
import type { CodeEdit, Space, Tool } from "./messages";
import type { DaichiPage } from "./page";
import type { Running } from "./running";
import type { GameTime } from "./time";

const TOOLS: Record<string, Tool> = { q: "hand", w: "move", e: "rotate", r: "scale", t: "rect" };
/** How far (px) a press may wander and still be a click. */
const CLICK_SLOP = 4;
/** Everything the user does that could reach the game. */
const INPUT = [
  ...["keydown", "keyup", "keypress", "wheel", "contextmenu", "click", "dblclick", "auxclick"],
  ...["pointerdown", "pointermove", "pointerup", "pointercancel"],
  ...["mousedown", "mousemove", "mouseup", "touchstart", "touchmove", "touchend", "touchcancel"],
];

const isTyping = (e: Event) =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

export class Editing implements EditorHost {
  private on = false;
  private editor: Editor | undefined;
  /** Counts the editors asked for: only the newest stays. */
  private asked = 0;
  private over: HTMLElement | undefined;
  private tool: Tool = "move";
  private options: { snap?: number; space: Space } = { space: "world" };
  private grid: boolean | undefined;
  /** The space key is down: the hand, for as long. */
  private space = false;
  /** Changes Daichi doesn't have yet, by file, and the undo step they belong to. */
  private readonly unsent = new Map<string, { group: string; ops: Map<string, PatchOp> }>();
  private refreshing = false;
  private edits = 0;
  private canWrite: { id: string; keys: string[] } | undefined;

  constructor(
    private readonly link: Link,
    private readonly page: DaichiPage,
    private readonly running: Running,
    private readonly time: GameTime,
    private readonly look_: Look,
  ) {
    for (const type of INPUT) addEventListener(type, this.keepFromGame, true);
    running.onReady(() => {
      if (this.on) void this.start();
    });
    page.onChange(() => this.look());
    link.on("select", ({ id }) => this.selected(id));
    link.on("writable", (m) => {
      this.canWrite = m;
      this.look();
    });
    link.on("pick", async ({ x, y }) => this.choose(this.inCanvas({ x, y })));
    link.on("tool", ({ tool, snap, space }) => {
      this.tool = tool;
      if (snap !== undefined) this.options.snap = snap;
      if (space) this.options.space = space;
      this.editor?.tool(tool, this.options);
      this.look();
    });
    link.on("grid", ({ show }) => {
      this.grid = show;
      this.editor?.grid?.(show);
      this.look();
    });
    link.on("focus", ({ id }) => this.focus(id));
    link.on("drop", ({ actor, x, y }) => {
      this.editor?.drop?.(actor, this.inCanvas({ x, y }));
      this.look();
    });
  }

  /** From now on the picture is edited, not played. */
  begin(): void {
    this.on = true;
    if (!this.page.alone) this.time.edit();
    void this.start();
  }

  private async start(): Promise<void> {
    const turn = ++this.asked;
    this.editor?.close?.();
    this.editor = undefined;
    this.surface();
    const editor = await this.running.ask("editor", this);
    if (turn !== this.asked) {
      editor?.close?.();
      return;
    }
    this.editor = editor;
    editor?.tool(this.tool, this.options);
    if (this.grid !== undefined) editor?.grid?.(this.grid);
    editor?.select(this.look_.selected);
    this.look();
  }

  // --- what an editor asks -----------------------------------------------------------------------

  surface(): HTMLElement {
    if (!this.over) {
      this.over = document.createElement("div");
      this.over.tabIndex = -1;
      this.over.style.cssText =
        "position:fixed;z-index:2147483647;outline:none;touch-action:none;user-select:none";
      document.body.append(this.over);
      this.listen(this.over);
      const place = () => {
        this.place();
        // A canvas of another size is empty.
        this.look();
      };
      addEventListener("resize", place);
      new ResizeObserver(place).observe(document.documentElement);
    }
    this.place();
    return this.over;
  }

  select(id: string | null): void {
    this.look_.select(id);
    this.link.send({ type: "select", id });
  }

  edit(file: string, group = `drag-${++this.edits}-${Date.now().toString(36)}`): Edit {
    const { page } = this;
    let late = false;
    page.hold(file, true);
    return {
      change: (ops, shown) => {
        if (shown) {
          late = true;
          page.note(file, ops);
        } else page.patch(file, ops, { force: true });
        this.queue(file, ops, group);
        this.look();
      },
      end: () => {
        this.flush();
        page.hold(file, false);
        if (late) page.reload({ [file]: page.fileJson(file) as Json });
        this.look();
      },
    };
  }

  async code(edit: CodeEdit): Promise<void> {
    const { id, site, changes } = edit;
    let write: Json | undefined;
    if (this.running.hooks.write) {
      await this.set(site, Object.fromEntries(changes.map((c) => [c.prop, c.after])));
      const keys = changes.map((c) => c.prop);
      write = await this.running.ask("write", id, keys);
    }
    this.link.send({ type: "code-edit", ...edit, ...(write !== undefined && { write }) });
    this.look();
  }

  /** Changes every thing made at a place in the game's files, or `only` one of them. */
  async set(site: string, values: Record<string, Json>, only?: string): Promise<void> {
    for (const { id, source } of this.look_.things)
      if ("code" in source && source.code === site && (!only || only === id))
        for (const [key, value] of Object.entries(values))
          await this.running.ask("set", id, key, value);
    this.look();
  }

  writable(id: string): readonly string[] | undefined {
    return this.canWrite?.id === id ? this.canWrite.keys : undefined;
  }

  /** At most once in each of the page's frames. */
  look(): void {
    if (this.refreshing) return;
    this.refreshing = true;
    clock.real.requestAnimationFrame(() => {
      this.refreshing = false;
      this.flush();
      void this.time.draw().then(() => this.look_.now());
    });
  }

  // --- edits -------------------------------------------------------------------------------------

  /** Ops set whole values, so only the newest of each counts, in the order they came. */
  private queue(file: string, ops: PatchOp[], group: string): void {
    const waiting = this.unsent.get(file);
    if (waiting && waiting.group !== group) this.flush();
    const queued = this.unsent.get(file) ?? { group, ops: new Map() };
    this.unsent.set(file, queued);
    for (const op of ops) {
      queued.ops.delete(op.path);
      queued.ops.set(op.path, op);
    }
  }

  private flush(): void {
    for (const [file, { group, ops }] of this.unsent)
      this.link.send({ type: "patch", file, ops: [...ops.values()], group });
    this.unsent.clear();
  }

  // --- what the user does ------------------------------------------------------------------------

  /** While the game stands still or is edited, nothing the user does reaches it. */
  private readonly keepFromGame = (e: Event): void => {
    if (!e.isTrusted || !(this.on || this.time.still)) return;
    if (this.on && e instanceof KeyboardEvent && !isTyping(e) && this.key(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!(this.over && e.composedPath().includes(this.over))) e.stopImmediatePropagation();
  };

  /** Whether the key is one of Daichi's own. */
  private key(e: KeyboardEvent): boolean {
    const key = e.key.toLowerCase();
    if (e.code === "Space" && this.page.mode.edit) {
      this.space = e.type === "keydown";
      this.showHand();
      return true;
    }
    if (e.type !== "keydown") return false;
    if (e.ctrlKey || e.metaKey) {
      if (key !== "z" && key !== "y") return false;
      this.link.send({ type: "command", name: key === "y" || e.shiftKey ? "redo" : "undo" });
      return true;
    }
    const tool = TOOLS[key];
    if (tool || key === "x") {
      if (tool) this.tool = tool;
      else this.options.space = this.options.space === "world" ? "local" : "world";
      this.editor?.tool(this.tool, this.options);
      this.link.send({ type: "tool", tool: this.tool, space: this.options.space });
      this.showHand();
      this.look();
      return true;
    }
    if (key === "f" && this.look_.selected) {
      this.focus(this.look_.selected);
      return true;
    }
    if (key === "escape") {
      this.selected(null);
      this.link.send({ type: "select", id: null });
      return true;
    }
    return false;
  }

  private listen(over: HTMLElement): void {
    // Here it ends: many games listen on the whole window.
    for (const type of INPUT) over.addEventListener(type, (e) => e.stopPropagation());
    over.addEventListener("contextmenu", (e) => e.preventDefault());
    // The keys that aren't Daichi's reach the editor too.
    over.addEventListener("pointerdown", () => over.focus({ preventScroll: true }), true);
    if (this.page.mode.edit) this.moveStage(over);
    // Asked when the press ends: by then the editor has said whether it was for a handle.
    let press: PointerEvent | undefined;
    over.addEventListener("pointerdown", (e) => {
      press = e.button === 0 ? e : undefined;
    });
    over.addEventListener("pointerup", (e) => {
      const from = press;
      press = undefined;
      if (!from || from.defaultPrevented) return;
      if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > CLICK_SLOP) return;
      void this.choose(this.inCanvas({ x: e.clientX, y: e.clientY }));
    });
  }

  private async choose(at: Point): Promise<void> {
    const id = (await this.look_.pick(at)) ?? null;
    this.selected(id);
    this.link.send({ type: "select", id });
  }

  private selected(id: string | null): void {
    this.editor?.select(id);
    this.look_.select(id);
    this.look();
  }

  private focus(id: string): void {
    if (this.page.mode.edit) this.toStage({ frame: true });
    else this.editor?.focus?.(id);
    this.look();
  }

  // --- a Scenario: Daichi's own stage is around the game, and its camera is left alone ------------

  private get hand(): boolean {
    return this.space || this.tool === "hand";
  }

  private showHand(): void {
    if (this.over && this.page.mode.edit) this.over.style.cursor = this.hand ? "grab" : "";
  }

  /** The wheel, the hand and the other mouse buttons move and zoom the stage. */
  private moveStage(over: HTMLElement): void {
    let from: Point | undefined;
    const listen = <T extends "pointerdown" | "pointermove" | "pointerup" | "wheel">(
      type: T,
      run: (e: HTMLElementEventMap[T]) => boolean,
    ) =>
      over.addEventListener(
        type,
        (e) => {
          if (run(e)) e.stopImmediatePropagation();
        },
        { capture: true, passive: false },
      );
    listen("wheel", (e) => {
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) this.toStage({ pan: [-e.deltaX, -e.deltaY] });
      else this.toStage({ zoom: Math.exp(-e.deltaY * 0.0015), at: [e.clientX, e.clientY] });
      return true;
    });
    listen("pointerdown", (e) => {
      if (!this.hand && e.button === 0) return false;
      over.setPointerCapture(e.pointerId);
      over.style.cursor = "grabbing";
      from = { x: e.clientX, y: e.clientY };
      return true;
    });
    listen("pointermove", (e) => {
      if (from) {
        this.toStage({ pan: [e.clientX - from.x, e.clientY - from.y] });
        from = { x: e.clientX, y: e.clientY };
      }
      return this.hand || from !== undefined;
    });
    listen("pointerup", () => {
      if (!from) return false;
      from = undefined;
      this.showHand();
      return true;
    });
  }

  private toStage(view: {
    pan?: [number, number];
    zoom?: number;
    at?: [number, number];
    frame?: boolean;
  }): void {
    window.parent.postMessage({ type: "daichi-stage", ...view }, "*");
  }

  // --- where the canvas is -----------------------------------------------------------------------

  private inCanvas({ x, y }: Point): Point {
    const { corner } = this.running;
    return { x: x - corner.x, y: y - corner.y };
  }

  private place(): void {
    if (!this.over) return;
    const { canvas } = this.running;
    const { left, top, width, height } = (
      canvas ?? document.documentElement
    ).getBoundingClientRect();
    Object.assign(this.over.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  }
}
