/**
 * Looks at what is in the game now and tells Daichi: the list, outlines, layout warnings, issues,
 * Scenarios, live numbers and the selected thing's values. It looks a few times a second, and right
 * after an edit, a step or a pause; `Link.tell` sends only what changed.
 */
import { clock } from "./head";
import type { Point, Screen } from "./hooks";
import type { Link } from "./link";
import { listOf } from "./list";
import type { TreeNode } from "./messages";
import type { DaichiPage } from "./page";
import { attempt, type Running } from "./running";
import type { Scenarios } from "./scenarios";
import { lintOf, partAt, partsOf, rectsOf } from "./screens";
import type { GameTime } from "./time";
import type { Watches } from "./watches";

const LOOK_MS = 250;

/** To a hundredth of a pixel: less is noise. */
const round = (v: number) => Math.round(v * 100) / 100;

export class Look {
  /** What is in the game, as last looked. */
  things: readonly TreeNode[] = [];
  selected: string | null = null;
  /** The Scenario that Scene view edits, once the game stands still on it; "" at its own start. */
  edited: string | undefined;
  /** Daichi draws every outline, also while the game runs. */
  private all = false;
  /** Parts of screens with a layout warning: Daichi marks them. */
  private marked: string[] = [];
  private looking: Promise<void> | undefined;
  private next: Promise<void> | undefined;
  private outlining = false;

  constructor(
    private readonly link: Link,
    private readonly page: DaichiPage,
    private readonly running: Running,
    private readonly time: GameTime,
    private readonly scenarios: Scenarios,
    private readonly watches: Watches,
  ) {
    link.on("outlines", (m) => {
      this.all = m.all;
      void this.now();
    });
    running.onReady(() => void this.now());
    clock.real.setInterval(() => {
      if (!this.looking) void this.now();
    }, LOOK_MS);
    // While the game runs, the outlines Daichi draws stay on their things.
    clock.after(() => {
      if (!clock.held && !this.outlining) void this.outline();
    });
  }

  /** Looks once more, after what happens now. */
  now(): Promise<void> {
    this.next ??= Promise.resolve(this.looking).then(() => {
      this.next = undefined;
      this.looking = this.look().finally(() => {
        this.looking = undefined;
      });
      return this.looking;
    });
    return this.next;
  }

  select(id: string | null): void {
    this.selected = id;
    void this.now();
  }

  /** What a click at a point of the picture means. */
  async pick({ x, y }: Point): Promise<string | undefined> {
    const { part, group } = partAt(this.screens(), { x, y });
    return part ?? (await this.running.ask("pick", x, y)) ?? group;
  }

  private screens(): readonly Screen[] {
    const { content } = this.running.hooks;
    return attempt("content.screens", () => content?.screens()) ?? [];
  }

  private async look(): Promise<void> {
    const { link, page } = this;
    link.tell({ type: "scenarios", scenarios: this.scenarios.list() });
    link.tell({ type: "watch", ...(await this.watches.now()) });
    link.tell({ type: "issues", issues: page.issues() });
    const screens = this.screens();
    const things = (await this.running.ask("tree")) ?? [];
    this.things = [...partsOf(screens, page.content), ...listOf(things)];
    link.tell({ type: "tree", nodes: [...this.things] });
    const lint = lintOf(screens);
    this.marked = lint.map((i) => i.node);
    link.tell({ type: "lint", issues: lint });
    await this.outline();
    const scene = attempt("scene", () => this.running.hooks.scene?.());
    link.tell({
      type: "status",
      up: this.running.isUp,
      ...(scene ? { scene } : {}),
      layouts: screens.map((s) => s.id),
      paused: this.time.still,
      ...(this.edited !== undefined && { scenario: this.edited }),
    });
    await this.values();
  }

  /** Every outline while the game stands still, or shows one file alone; else what Daichi draws. */
  private async outline(): Promise<void> {
    const every = this.all || this.time.still || this.page.alone;
    const only = every ? undefined : [...(this.selected ? [this.selected] : []), ...this.marked];
    this.outlining = true;
    const rects =
      only?.length === 0
        ? {}
        : {
            ...rectsOf(this.screens(), only),
            ...(await this.running.ask("rects", only)),
          };
    this.outlining = false;
    const { x, y } = this.running.corner;
    this.link.tell({
      type: "rects",
      rects: Object.fromEntries(
        Object.entries(rects).map(([id, r]) => [
          id,
          { x: round(x + r.x), y: round(y + r.y), w: round(r.w), h: round(r.h) },
        ]),
      ),
    });
  }

  /** The values of the selected thing, when code made it: a content file's are in the file. */
  private async values(): Promise<void> {
    const thing = this.things.find((t) => t.id === this.selected);
    const fields =
      thing && "code" in thing.source ? await this.running.ask("props", thing.id) : undefined;
    this.link.tell({ type: "props", id: fields && thing ? thing.id : null, fields: fields ?? [] });
  }
}
