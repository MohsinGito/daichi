/**
 * Bot runs: a scripted bot plays the real game in Daichi's headless runner, as one player type (its
 * `mistakes` and `reactionMs`). A level it can play has a Scenario with the level's id that puts the
 * game there and exports `bot`: what can be done, and when it's over. It only measures: attempts
 * and passes per level, minutes per attempt, dead ends (nothing it does changes the bot's state for
 * a while), attempts that never end, time to each step and to the first reward, errors.
 *
 * On a page opened with `?daichi=game&daichiBot=1`; the runner calls `__daichiBot.start(plan)` and
 * polls `__daichiBot.result()`. Not an LLM: bots are numbers, like player types.
 */

import type { RetentionEvent } from "@daichi/runtime/parts/retention/retention";
import { onPart } from "./parts";
import { type ScenarioFiles, type Scenarios, scenarioId } from "./scenarios";
import { seeded } from "./take";

/** An action a bot can take in a level; `best` is the hint it follows when not making a mistake. */
export interface BotAction {
  id: string;
  best?: number | boolean;
}

/**
 * What a bot can do in one level (a Scenario file's `bot`). `state()` says when it's over; any
 * other fields it returns (a position, a score) let bots notice a dead end: nothing they do changes
 * them for a while.
 */
export interface LevelBot {
  actions: () => BotAction[];
  act: (id: string) => void;
  state: () => { done?: boolean; failed?: boolean; [key: string]: unknown };
}

export interface BotPlan {
  /** Level ids in play order. */
  levels: string[];
  /** Chance an action is a random one instead of the `best`. */
  mistakes: number;
  /** Time between actions, ms (jittered ±20%). */
  reactionMs: number;
  seed: number;
  /** Attempts per level. */
  attempts: number;
  /** Nothing in the bot's state changed for this long: a dead end. */
  deadEndMs: number;
  /** An attempt longer than this never ended. */
  attemptMs: number;
  /** How long to wait for a level to start. */
  waitMs: number;
}

const BOT_DEFAULTS: Omit<BotPlan, "levels" | "seed"> = {
  mistakes: 0.1,
  reactionMs: 300,
  attempts: 3,
  deadEndMs: 15_000,
  attemptMs: 180_000,
  waitMs: 10_000,
};

export interface BotLevelResult {
  /** Attempts that started. */
  attempts: number;
  passes: number;
  fails: number;
  deadEnds: number;
  /** Attempts still going after `attemptMs`. */
  timeouts: number;
  /** Time of the attempts that passed or failed, ms. */
  attemptMs: number;
  timed: number;
  /** The level started. */
  reached: boolean;
  /** The level's Scenario says what a bot can do (`bot`). */
  playable: boolean;
  /** The game has a Scenario with the level's id. */
  scenario: boolean;
}

export interface BotResult {
  levels: Record<string, BotLevelResult>;
  /** Ms from the start of the run to each step reached. */
  steps: Record<string, number>;
  /** Ms to the first reward the game asked the economy for. */
  firstRewardMs?: number;
  errors: string[];
  ms: number;
}

/** What the bot needs from the page (a fake in tests). */
export interface BotHost {
  /** What a bot can do in a level, once its Scenario file has loaded. */
  bot(level: string): LevelBot | undefined;
  hasScenario(id: string): boolean;
  /** Puts the game in the level; settles once it is there, false when that failed. */
  scenario(id: string): Promise<boolean>;
  onEvents(fn: (events: RetentionEvent[]) => void): () => void;
  onReward(fn: () => void): () => void;
  onError(fn: (message: string) => void): () => void;
  now(): number;
  sleep(ms: number): Promise<void>;
}

/** The action to take: the best hint unless this one is a mistake. */
export function pickAction(
  actions: BotAction[],
  mistakes: number,
  r: () => number,
): BotAction | undefined {
  if (actions.length === 0) return undefined;
  const random = () => actions[Math.floor(r() * actions.length)] as BotAction;
  if (r() < mistakes) return random();
  const score = (a: BotAction) =>
    typeof a.best === "number" ? a.best : a.best === true ? 1 : a.best === false ? 0 : null;
  const scored = actions.filter((a) => score(a) !== null);
  if (scored.length === 0) return random();
  const top = Math.max(...scored.map((a) => score(a) as number));
  const best = scored.filter((a) => score(a) === top);
  return best[Math.floor(r() * best.length)];
}

/** The bot's state without `done`/`failed`: what changes while the bot gets somewhere. */
function progressKey(state: Record<string, unknown>): string | null {
  const { done: _d, failed: _f, ...rest } = state;
  if (Object.keys(rest).length === 0) return null;
  try {
    return JSON.stringify(rest);
  } catch {
    return null;
  }
}

function safeState(d: LevelBot): Record<string, unknown> {
  try {
    return d.state() ?? {};
  } catch {
    return {};
  }
}

const fresh = (d: LevelBot) => {
  const s = safeState(d);
  return !s.done && !s.failed;
};

/** Plays the plan and returns what it measured. */
export async function runBot(host: BotHost, plan: BotPlan): Promise<BotResult> {
  const r = seeded(plan.seed);
  const t0 = host.now();
  const result: BotResult = { levels: {}, steps: {}, errors: [], ms: 0 };
  /** Outcome marks since the attempt began, for the level being played. */
  let marks: { id: string; outcome: string }[] = [];
  const offEvents = host.onEvents((events) => {
    for (const e of events) {
      if (e.type === "step" && e.id && result.steps[e.id] === undefined)
        result.steps[e.id] = host.now() - t0;
      if (e.type === "level" && e.id && e.outcome) marks.push({ id: e.id, outcome: e.outcome });
    }
  });
  const offReward = host.onReward(() => {
    if (result.firstRewardMs === undefined) result.firstRewardMs = host.now() - t0;
  });
  const offError = host.onError((m) => {
    if (result.errors.length < 20) result.errors.push(m.slice(0, 300));
  });

  const waitFor = async (ok: () => boolean): Promise<boolean> => {
    const until = host.now() + plan.waitMs;
    while (!ok()) {
      if (host.now() >= until) return false;
      await host.sleep(100);
    }
    return true;
  };

  try {
    for (const level of plan.levels) {
      const bot = host.bot(level);
      const lr: BotLevelResult = {
        attempts: 0,
        passes: 0,
        fails: 0,
        deadEnds: 0,
        timeouts: 0,
        attemptMs: 0,
        timed: 0,
        reached: false,
        playable: bot !== undefined,
        scenario: host.hasScenario(level),
      };
      result.levels[level] = lr;
      if (!bot) continue;
      for (let a = 0; a < plan.attempts; a++) {
        if (!(await host.scenario(level)) || !(await waitFor(() => fresh(bot)))) break;
        lr.reached = true;
        lr.attempts++;
        marks = [];
        const began = host.now();
        let key = progressKey(safeState(bot));
        let changed = began;
        let outcome: "pass" | "fail" | "dead" | "timeout";
        for (;;) {
          const s = safeState(bot);
          const marked = marks.filter((m) => m.id === level);
          if (s.done || marked.some((m) => m.outcome === "done")) {
            outcome = "pass";
            break;
          }
          if (s.failed || marked.some((m) => m.outcome === "fail")) {
            outcome = "fail";
            break;
          }
          const now = host.now();
          if (now - began > plan.attemptMs) {
            outcome = "timeout";
            break;
          }
          const k = progressKey(s);
          if (k !== key) {
            key = k;
            changed = now;
          } else if (k !== null && now - changed > plan.deadEndMs) {
            outcome = "dead";
            break;
          }
          let actions: BotAction[] = [];
          try {
            actions = bot.actions();
          } catch {
            actions = [];
          }
          const action = pickAction(actions, plan.mistakes, r);
          if (action) {
            try {
              bot.act(action.id);
            } catch (err) {
              if (result.errors.length < 20) result.errors.push(String(err).slice(0, 300));
            }
          }
          const jitter = 0.8 + 0.4 * r();
          await host.sleep(Math.max(16, plan.reactionMs * jitter));
        }
        const took = host.now() - began;
        if (outcome === "pass") lr.passes++;
        else if (outcome === "fail") lr.fails++;
        else if (outcome === "dead") lr.deadEnds++;
        else lr.timeouts++;
        if (outcome === "pass" || outcome === "fail") {
          lr.attemptMs += took;
          lr.timed++;
        }
      }
    }
  } finally {
    offEvents();
    offReward();
    offError();
  }
  result.ms = host.now() - t0;
  return result;
}

/** The page's bot, for the headless runner: `__daichiBot.start(plan)`, then poll `result()`. */
export function installBot(scenarios: Scenarios, files: ScenarioFiles): void {
  let done: BotResult | { error: string } | null = null;
  let started = false;
  const bots = new Map<string, LevelBot>();
  const load = async (levels: string[]) => {
    for (const [path, file] of Object.entries(files)) {
      const id = scenarioId(path);
      if (!id || !levels.includes(id)) continue;
      const { bot } = await file();
      if (bot) bots.set(id, bot);
    }
  };
  const host: BotHost = {
    bot: (level) => bots.get(level),
    hasScenario: (id) => scenarios.has(id),
    scenario: (id) =>
      scenarios.run(id).then(
        () => true,
        (error) => {
          console.error(`[daichi] scenario "${id}" failed`, error);
          return false;
        },
      ),
    onEvents: (fn) =>
      onPart("retention", (retention) => retention.onEvents((_, events) => fn(events))),
    onReward: (fn) => onPart("economy", (economy) => economy.onReward(() => fn())),
    onError: (fn) => {
      const h = (e: ErrorEvent) => fn(e.message);
      window.addEventListener("error", h);
      return () => window.removeEventListener("error", h);
    },
    now: () => performance.now(),
    sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
  };
  (globalThis as Record<string, unknown>).__daichiBot = {
    start(plan: Partial<BotPlan> & { levels: string[] }) {
      if (started) return "started";
      started = true;
      void load(plan.levels)
        .then(() => runBot(host, { ...BOT_DEFAULTS, seed: 1, ...plan }))
        .then((r) => {
          done = r;
        })
        .catch((err: unknown) => {
          done = { error: err instanceof Error ? err.message : String(err) };
        });
      return "started";
    },
    result: () => done,
  };
}
