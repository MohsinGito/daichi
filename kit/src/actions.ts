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
 * `run` gets the game (as Scenarios do), what the user filled in, and the Scenario toolkit.
 */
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
  private readonly actions = new Map<string, (inputs: Inputs) => unknown>();

  constructor(
    files: ActionFiles,
    private readonly running: Running,
    kit: () => ScenarioKit,
  ) {
    for (const [path, load] of Object.entries(files)) {
      const id = actionId(path);
      if (!id) continue;
      this.add(id, async (inputs) => {
        const m = await load();
        if (typeof m.run !== "function") throw new Error(`action ${id} doesn't export run`);
        const filled = withDefaults(m.inputs, inputs);
        return m.run(running.hooks.game as never, filled as never, kit());
      });
    }
  }

  add(id: string, run: (inputs: Inputs) => unknown): void {
    this.actions.set(id, run);
  }

  /** Runs one and waits for it: what it says to the user, or why it failed. */
  async run(id: string, inputs: Inputs): Promise<{ ok: boolean; message?: string }> {
    const { hooks } = this.running;
    const run = this.actions.get(id) ?? (hooks.action && ((i) => hooks.action?.(id, i as never)));
    if (!run) return { ok: false, message: `No action "${id}" in the game.` };
    try {
      const said = await run(inputs);
      return {
        ok: true,
        ...(said === undefined || said === null ? {} : { message: String(said) }),
      };
    } catch (error) {
      console.error(`[daichi] action "${id}" failed`, error);
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }
}
