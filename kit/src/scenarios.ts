/**
 * Scenario files (doc 29): `.daichi/scenarios/<group>/<id>.scenario.ts`, kept in Daichi's folder
 * (not the game's code) and found by name the way Storybook finds `*.stories.ts`. Only the dev
 * link imports them, so the game's builds never contain them. Shortcuts several Scenarios use sit
 * beside them (`.daichi/scenarios/shared/`) and import the game's code by relative path.
 *
 * ```ts
 * // .daichi/scenarios/fights/boss.scenario.ts
 * import { startLevel } from "../shared/start";
 * export const name = "Boss fight, full health";
 * export async function run(game, daichi) {
 *   await startLevel(game, "Boss", { hp: 100 });
 *   await daichi.settled(); // resolves once the fight has finished coming in
 * }
 * ```
 *
 * `run`'s second argument is the toolkit (`toolkit.ts`): waits by frames and state, taps and keys.
 *
 * A file can also hold chapters: one jump point per moment, like the cases of a test file. Each
 * sets up right before its moment and plays it, and is a Scenario of its own, `<id>.<chapter>`:
 *
 * ```ts
 * export const chapters = {
 *   "final-slam": { name: "The Warlord's final slam", run: async (game, daichi) => { … } },
 * };
 * ```
 *
 * `inputs` are what the user sets before it starts (Play shows them as boxes); `run` gets them
 * as its third argument, each the user's value or its `default`. `events` are buttons the user
 * fires while it runs ("Drop a loot box"): each runs in the game as the action `<id>:<key>`.
 *
 * ```ts
 * export const inputs = { hp: { type: "number", default: 100 } };
 * export async function run(game, daichi, { hp }) { … }
 * export const events = {
 *   "loot-drop": { name: "Drop a loot box", run: (game, inputs, daichi) => dropLoot(game) },
 * };
 * ```
 *
 * A level's Scenario (its id is the level's) can say what a bot does there, so Daichi's player
 * types can play it (`bot.ts`):
 *
 * ```ts
 * export const bot = {
 *   actions: () => [{ id: "left" }, { id: "jump", best: nearPit() }],
 *   act: (id) => press(id),
 *   state: () => ({ done: won(), failed: dead(), x: hero().x }),
 * };
 * ```
 *
 * What `game` is, each engine's link says (`Hooks.game`).
 */
import type { Actions } from "./actions";
import type { LevelBot } from "./bot";
import { clock } from "./head";
import type { Running } from "./running";
import { type ScenarioKit, Superseded } from "./toolkit";
import { TRACE_TAIL_MS, trace } from "./trace";

/** One line of the list in Play and Scene view. */
export interface ScenarioInfo {
  id: string;
  name: string;
  /** What the user can set before it starts. */
  inputs?: Record<string, ScenarioInput>;
}

/** What the user fills in: `number`, `text`, `toggle` or `choice` (with `options`). */
export interface ScenarioInput {
  type: "number" | "text" | "toggle" | "choice";
  label?: string;
  default?: number | string | boolean;
  options?: string[];
}

export type Inputs = Record<string, unknown>;

export interface ScenarioChapter {
  /** What Daichi calls it; its key when absent. */
  name?: string;
  /** Sets up right before the moment and plays it. May return a promise. */
  run: (game: never, daichi: ScenarioKit, inputs: Inputs) => unknown;
}

export interface ScenarioEvent {
  /** What its button says; its key when absent. */
  name?: string;
  inputs?: Record<string, ScenarioInput>;
  /** Makes it happen in the running game. What it returns shows under the button. */
  run: (game: never, inputs: Inputs, daichi: ScenarioKit) => unknown;
}

export interface ScenarioModule {
  /** Puts the game in the situation. May return a promise. */
  run?: (game: never, daichi: ScenarioKit, inputs: Inputs) => unknown;
  /** What Daichi calls it; the file name when absent. */
  name?: string;
  /** What the user can set before it starts (its chapters too). */
  inputs?: Record<string, ScenarioInput>;
  /** Jump points to its moments, by key: each is the Scenario `<id>.<key>`. */
  chapters?: Record<string, ScenarioChapter>;
  /** Buttons the user fires while it runs, by key: each is the action `<id>:<key>`. */
  events?: Record<string, ScenarioEvent>;
  /** What a bot can do here, for a Scenario that is one of the game's levels. */
  bot?: LevelBot;
}

/** Each input's `default`, then what the user set. */
export function withDefaults(
  spec: Record<string, ScenarioInput> | undefined,
  given: Inputs = {},
): Inputs {
  const out: Inputs = {};
  for (const [key, input] of Object.entries(spec ?? {}))
    if (input && "default" in input) out[key] = input.default;
  return { ...out, ...given };
}

/** Chapter keys Daichi can use in an id (and a file name). */
const CHAPTER_KEY = /^[A-Za-z0-9_-]+$/;

export type ScenarioFiles = Record<string, () => Promise<ScenarioModule>>;

/** `boss` for `.daichi/scenarios/fights/boss.scenario.ts`. */
export function scenarioId(path: string): string | undefined {
  const m = /([^/]+)\.scenario\.(?:ts|tsx|js|mjs)$/.exec(path);
  return m?.[1] || undefined;
}

interface Scenario {
  name: string;
  run: (inputs?: Inputs) => Promise<void>;
}

/** Every Scenario of the game: the files in `.daichi/scenarios/`, and the engine's own. */
export class Scenarios {
  private readonly scenarios = new Map<string, Scenario>();
  /** The ones the engine lists, for a game that isn't JavaScript. */
  private readonly engines = new Map<string, Scenario & ScenarioInfo>();
  /** Every file has loaded, or failed to: from here on a missing Scenario isn't there. */
  readonly loaded: Promise<void>;

  constructor(
    files: ScenarioFiles,
    private readonly running: Running,
    private readonly actions: Actions,
    /** A fresh toolkit for each run (its `happened` counts from when it's made). */
    private readonly kit: () => ScenarioKit,
  ) {
    const loading = Object.entries(files).map(async ([path, load]) => {
      const id = scenarioId(path);
      if (!id) return;
      // Listed at once, by its file's name.
      this.add(id, id, async (inputs) => {
        const m = await load();
        if (typeof m.run !== "function") throw new Error(`Scenario ${id} doesn't export run`);
        await m.run(running.hooks.game as never, kit(), withDefaults(m.inputs, inputs));
      });
      // Running a file that doesn't load says why.
      await load().then(
        (m) => this.addFile(id, m),
        () => {},
      );
    });
    this.loaded = Promise.all(loading).then(() => {});
    running.onReady(() => void this.askEngine());
  }

  list(): ScenarioInfo[] {
    return [
      ...[...this.scenarios].map(([id, { name }]) => ({ id, name })),
      ...[...this.engines.values()].map(({ run: _, ...info }) => info),
    ];
  }

  has(id: string): boolean {
    return this.scenarios.has(id) || this.engines.has(id);
  }

  /** Runs one and waits for it. Throws what went wrong. */
  async run(id: string, inputs?: Inputs): Promise<void> {
    if (!this.has(id)) await this.loaded;
    const scenario = this.scenarios.get(id) ?? this.engines.get(id);
    if (!scenario) throw new Error(`The game has no Scenario "${id}"`);
    await scenario.run(inputs);
  }

  /** What it uses is noted from its start until a little after it is there (doc 29). */
  private add(id: string, name: string, run: (inputs?: Inputs) => Promise<unknown>): void {
    this.scenarios.set(id, {
      name,
      run: async (inputs) => {
        const noting = trace.begin(id);
        try {
          await run(inputs);
          // Also where the game stands still once it is there.
          clock.real.setTimeout(() => trace.end(noting), TRACE_TAIL_MS);
        } catch (error) {
          trace.end(noting);
          // A newer pick replaced it; any other failure is the caller's to report.
          if (!(error instanceof Superseded)) throw error;
        }
      },
    });
  }

  private addFile(id: string, m: ScenarioModule): void {
    const game = () => this.running.hooks.game as never;
    const file = this.scenarios.get(id);
    if (file && m.name) file.name = m.name;
    for (const [key, chapter] of Object.entries(m.chapters ?? {})) {
      if (!CHAPTER_KEY.test(key) || typeof chapter?.run !== "function") continue;
      this.add(`${id}.${key}`, chapter.name || key, async (inputs) =>
        chapter.run(game(), this.kit(), withDefaults(m.inputs, inputs)),
      );
    }
    for (const [key, event] of Object.entries(m.events ?? {})) {
      if (!CHAPTER_KEY.test(key) || typeof event?.run !== "function") continue;
      this.actions.add(`${id}:${key}`, (inputs) =>
        event.run(game(), withDefaults(event.inputs, inputs), this.kit()),
      );
    }
  }

  private async askEngine(): Promise<void> {
    this.engines.clear();
    for (const info of (await this.running.ask("scenarios")) ?? [])
      this.engines.set(info.id, {
        ...info,
        run: async (inputs) => {
          await this.running.hooks.scenario?.(info.id, withDefaults(info.inputs, inputs) as never);
        },
      });
  }
}
