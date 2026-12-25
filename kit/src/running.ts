/** The game that runs now, as its engine's newest `ready` says. */
import type { Hooks, Point } from "./hooks";

/** The hooks that are functions. */
type Asked = {
  [K in keyof Hooks]-?: NonNullable<Hooks[K]> extends (...args: never[]) => unknown ? K : never;
}[keyof Hooks];
type Fn<K extends Asked> = Extract<Hooks[K], (...args: never[]) => unknown>;

const reported = new Set<string>();

/** An error in an engine's hook: said once, since most are asked again and again. */
function failed(name: string, error: unknown): void {
  const text = `[daichi] the engine's ${name}() failed: ${error instanceof Error ? error.message : String(error)}`;
  if (reported.has(text)) return;
  reported.add(text);
  console.error(text, error);
}

/** What a hook that answers at once gives; nothing when it failed. */
export function attempt<T>(name: string, answer: () => T): T | undefined {
  try {
    return answer();
  } catch (error) {
    failed(name, error);
    return undefined;
  }
}

export class Running {
  hooks: Hooks = {};
  isUp = false;
  /** What the newest `ready` set off. */
  private told: Promise<unknown> | undefined;
  private firstReady!: () => void;
  private readonly first: Promise<void>;
  private readonly listeners = new Set<() => unknown>();

  /** `side` settles when this game's own side of the link has run: it may say `ready` once more. */
  constructor(private readonly side: Promise<unknown> = Promise.resolve()) {
    this.first = new Promise((done) => {
      this.firstReady = done;
    });
  }

  /** Settles when the game is up and has what it must know first (its numbers). */
  get up(): Promise<void> {
    return this.isThere();
  }

  private async isThere(): Promise<void> {
    await this.side;
    await this.first;
    let told: Promise<unknown> | undefined;
    while (told !== this.told) {
      told = this.told;
      await told;
    }
  }

  /** The engine has a new game object, or says that there is none. */
  ready(hooks: Hooks): void {
    this.hooks = hooks;
    this.told = Promise.all([...this.listeners].map((fn) => fn()));
    this.isUp = true;
    this.firstReady();
  }

  /** Calls `fn` for each game that comes up; what it gives is waited for before anything starts in it. */
  onReady(fn: () => unknown): void {
    this.listeners.add(fn);
  }

  /** What a hook answers; nothing when the engine doesn't have it, or it failed. */
  async ask<K extends Asked>(
    name: K,
    ...args: Parameters<Fn<K>>
  ): Promise<Awaited<ReturnType<Fn<K>>> | undefined> {
    const hook = this.hooks[name] as ((...args: unknown[]) => unknown) | undefined;
    if (!hook) return undefined;
    try {
      return (await hook.apply(this.hooks, args)) as Awaited<ReturnType<Fn<K>>>;
    } catch (error) {
      failed(name, error);
      return undefined;
    }
  }

  /** The canvas the game draws on now. */
  get canvas(): HTMLCanvasElement | undefined {
    return attempt("canvas", () => this.hooks.canvas?.());
  }

  /** Where the canvas is in the page: Daichi counts from the page's corner, hooks from the canvas's. */
  get corner(): Point {
    const box = this.canvas?.getBoundingClientRect();
    return { x: box?.left ?? 0, y: box?.top ?? 0 };
  }
}
