import type { RetentionEvent } from "@daichi/runtime/parts/retention/retention";
import { describe, expect, it, vi } from "vitest";
import { type BotHost, type BotPlan, type LevelBot, pickAction, runBot } from "./bot";

// There is no page here whose clock could be held.
vi.mock("./head", () => ({ clock: { real: globalThis } }));

/** A fake page: each level has a Scenario; `pass` decides an attempt from the actions taken. */
function host(options: { bot: boolean; pass: (actions: string[]) => boolean | null }): BotHost {
  let t = 0;
  let level = "";
  let taken: string[] = [];
  let state: { done?: boolean; failed?: boolean; x: number } = { x: 0 };
  const sinks = new Set<(e: RetentionEvent[]) => void>();
  const emit = (e: Omit<RetentionEvent, "t" | "session" | "playMs">) => {
    for (const s of sinks) s([{ ...e, t, session: "s", playMs: t }]);
  };
  const bot: LevelBot = {
    actions: () => [
      { id: "left", best: 0 },
      { id: "right", best: 1 },
    ],
    act: (a) => {
      taken.push(a);
      state = { ...state, x: state.x + (a === "right" ? 1 : 0) };
      const out = options.pass(taken);
      if (out === true) {
        state = { ...state, done: true };
        emit({ type: "level", id: level, outcome: "done" });
      } else if (out === false) state = { ...state, failed: true };
    },
    state: () => state,
  };
  return {
    bot: () => (options.bot ? bot : undefined),
    hasScenario: () => true,
    scenario: async (id) => {
      level = id;
      taken = [];
      state = { x: 0 };
      emit({ type: "level", id, outcome: "start" });
      if (id === "l1") emit({ type: "step", id: "move" });
      return true;
    },
    onEvents: (fn) => {
      sinks.add(fn);
      return () => sinks.delete(fn);
    },
    onReward: () => () => {},
    onError: () => () => {},
    now: () => t,
    sleep: async (ms) => {
      t += ms;
    },
  };
}

const plan = (over: Partial<BotPlan> = {}): BotPlan => ({
  levels: ["l1", "l2"],
  mistakes: 0,
  reactionMs: 100,
  seed: 3,
  attempts: 3,
  deadEndMs: 5000,
  attemptMs: 60_000,
  waitMs: 1000,
  ...over,
});

describe("bot runs", () => {
  it("follows the best hint unless making a mistake", () => {
    const acts = [{ id: "a", best: 0 }, { id: "b", best: 2 }, { id: "c" }];
    expect(pickAction(acts, 0, () => 0.5)?.id).toBe("b");
    expect(pickAction([{ id: "x" }], 0, () => 0.1)?.id).toBe("x");
    expect(pickAction([], 0, () => 0.1)).toBeUndefined();
  });

  it("measures passes per level through its Scenario, and the time to steps", async () => {
    const r = await runBot(host({ bot: true, pass: (a) => (a.length >= 3 ? true : null) }), plan());
    expect(r.levels.l1).toMatchObject({ attempts: 3, passes: 3, playable: true, scenario: true });
    expect(r.levels.l2?.passes).toBe(3);
    expect(r.steps.move).toBeDefined();
  });

  it("stops an attempt that never ends, and doesn't play a level without a bot", async () => {
    const long = await runBot(
      host({ bot: true, pass: () => null }),
      plan({ levels: ["l1"], attempts: 1 }),
    );
    expect(long.levels.l1).toMatchObject({ attempts: 1, timeouts: 1, passes: 0 });
    const r = await runBot(host({ bot: false, pass: () => null }), plan({ levels: ["l9"] }));
    expect(r.levels.l9).toMatchObject({ reached: false, attempts: 0, playable: false });
  });

  it("counts a state that stops changing as a dead end", async () => {
    const stuck: LevelBot = {
      actions: () => [{ id: "wait" }],
      act: () => {},
      state: () => ({ x: 1 }),
    };
    const page = { ...host({ bot: true, pass: () => null }), bot: () => stuck };
    const r = await runBot(page, plan({ levels: ["l1"], attempts: 2 }));
    expect(r.levels.l1).toMatchObject({ attempts: 2, deadEnds: 2, passes: 0 });
  });
});
