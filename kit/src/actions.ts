/**
 * Action files: `.daichi/actions/<group>/<id>.action.ts`, buttons the user clicks in Play › Actions
 * ("Give 1000 coins", "Clear save", "Unlock every level"). Agents write them for each game; like
 * Scenarios they sit in Daichi's folder and only the dev link loads them, so the game's builds never
 * contain them. Daichi lists them from the files; the ones that need the game (the default) run
 * here when the user clicks them.
 *
 * ```ts
 * // .daichi/actions/player/give-coins.action.ts
 * export const name = "Give coins";
 * export const inputs = { amount: { type: "number", default: 1000 } };
 * export function run(game, { amount }: { amount: number }) {
 *   game.registry.inc("coins", amount);
 *   return `Coins: ${game.registry.get("coins")}`; // shown to the user
 * }
 * ```
 *
 * `run` gets the game (as Scenarios do), what the user filled in, and the Scenario toolkit. Without a
 * `run` the engine does it, in its own language (`Hooks.action`).
 */
import type { JsonObject } from "@daichi/runtime/content/json";
import type { Running } from "./running";
import { type Inputs, type ScenarioInput, withDefaults } from "./scenarios";
import type { ScenarioKit } from "./toolkit";

export interface ActionModule {
  /** What the user fills in. */
  inputs?: Record<string, ScenarioInput>;
  run?: (game: never, inputs: never, daichi: ScenarioKit) => unknown;
}

export type ActionFiles = Record<string, () => Promise<ActionModule>>;

/** `give-coins` for `/.daichi/actions/player/give-coins.action.ts`. */
function actionId(path: string): string | undefined {
  return /\/([^/]+)\.action\.(?:ts|tsx|js|mjs)$/.exec(path)?.[1] || undefined;
}

export class Actions {
  private readonly actions = new Map<string, () => Promise<ActionModule>>();

  constructor(
    files: ActionFiles,
    private readonly running: Running,
    private readonly kit: () => ScenarioKit,
  ) {
    for (const [path, load] of Object.entries(files)) {
      const id = actionId(path);
      if (id) this.add(id, load);
    }
  }

  add(id: string, load: () => Promise<ActionModule>): void {
    this.actions.set(id, load);
  }

  /** Runs one and waits for it: what it says to the user, or why it failed. */
  async run(id: string, inputs: Inputs): Promise<{ ok: boolean; message?: string }> {
    const load = this.actions.get(id);
    if (!load) return { ok: false, message: `No action "${id}" in the game.` };
    try {
      const said = await this.start(id, await load(), inputs);
      return {
        ok: true,
        ...(said === undefined || said === null ? {} : { message: String(said) }),
      };
    } catch (error) {
      console.error(`[daichi] action "${id}" failed`, error);
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  /** Its file does it, or the engine by its id. */
  private async start(id: string, m: ActionModule, inputs: Inputs): Promise<unknown> {
    const { hooks } = this.running;
    const filled = withDefaults(m.inputs, inputs);
    if (m.run) return m.run(hooks.game as never, filled as never, this.kit());
    if (hooks.action) return hooks.action(id, filled as JsonObject);
    throw new Error(`Action ${id} doesn't export run`);
  }
}
