import { afterEach, describe, expect, it, vi } from "vitest";
import { Actions } from "./actions";
import { Running } from "./running";
import { type ScenarioModule, Scenarios } from "./scenarios";
import type { ScenarioKit } from "./toolkit";

// There is no page here whose clock could be held.
vi.mock("./head", () => ({ clock: { real: globalThis } }));

const kit = () => ({}) as ScenarioKit;

function game(files: Record<string, () => Promise<ScenarioModule>>) {
  const running = new Running();
  const actions = new Actions({}, running, kit);
  return { running, actions, scenarios: new Scenarios(files, running, actions, kit) };
}

const BOSS = "/.daichi/scenarios/boss.scenario.ts";

afterEach(() => vi.restoreAllMocks());

describe("Scenarios", () => {
  it("starts with what the user set over the defaults, and fires its events", async () => {
    const got: unknown[] = [];
    const { actions, scenarios } = game({
      [BOSS]: async () => ({
        inputs: { hp: { type: "number", default: 100 }, hard: { type: "toggle", default: false } },
        run: (_game, _kit, inputs) => got.push(inputs),
        events: {
          "loot-drop": {
            inputs: { count: { type: "number", default: 1 } },
            run: (_game, inputs) => `dropped ${inputs.count}`,
          },
        },
      }),
    });
    await scenarios.run("boss", { hp: 30 });
    await scenarios.run("boss");
    expect(got).toEqual([
      { hp: 30, hard: false },
      { hp: 100, hard: false },
    ]);
    const drop = (inputs: Record<string, unknown>) => actions.run("boss:loot-drop", inputs);
    expect(await drop({})).toEqual({ ok: true, message: "dropped 1" });
    expect(await drop({ count: 3 })).toEqual({ ok: true, message: "dropped 3" });
  });

  it("says why one isn't there: it failed, doesn't load, or there is none", async () => {
    const { scenarios } = game({
      [BOSS]: async () => ({
        run: () => {
          throw new Error("no such level");
        },
      }),
      "/.daichi/scenarios/broken.scenario.ts": () => Promise.reject(new Error("can't load it")),
    });
    await expect(scenarios.run("boss")).rejects.toThrow("no such level");
    await expect(scenarios.run("broken")).rejects.toThrow("can't load it");
    await expect(scenarios.run("shop")).rejects.toThrow('no Scenario "shop"');
    expect(scenarios.list().map((s) => s.id)).toEqual(["boss", "broken"]);
  });

  it("has the engine's own beside the files, from the newest game", async () => {
    const { running, scenarios } = game({ [BOSS]: async () => ({ name: "Boss", run: () => {} }) });
    const opened: unknown[] = [];
    running.ready({
      scenarios: async () => [
        { id: "cave", name: "Cave", inputs: { light: { type: "number", default: 2 } } },
      ],
      scenario: (id, inputs) => {
        opened.push([id, inputs]);
      },
    });
    await vi.waitFor(() => expect(scenarios.has("cave")).toBe(true));
    await scenarios.run("cave");
    expect(opened).toEqual([["cave", { light: 2 }]]);
    running.ready({});
    await vi.waitFor(() => expect(scenarios.list()).toEqual([{ id: "boss", name: "Boss" }]));
  });
});

describe("Actions", () => {
  it("run with their defaults, and say why they failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const running = new Running();
    running.ready({ game: { score: 5 } });
    const actions = new Actions(
      {
        "/.daichi/actions/add-score.action.ts": async () => ({
          inputs: { amount: { type: "number", default: 10 } },
          run: (game: { score: number }, inputs: { amount: number }) =>
            `Score: ${game.score + inputs.amount}`,
        }),
        "/.daichi/actions/empty.action.ts": async () => ({}),
      },
      running,
      kit,
    );
    expect(await actions.run("add-score", {})).toEqual({ ok: true, message: "Score: 15" });
    expect(await actions.run("empty", {})).toMatchObject({ ok: false });
    expect(await actions.run("gone", {})).toEqual({
      ok: false,
      message: 'No action "gone" in the game.',
    });
  });
});
