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

  it("leaves to the engine what has no run in its file", async () => {
    const { running, actions, scenarios } = game({
      [BOSS]: async () => ({
        inputs: { hp: { type: "number", default: 100 } },
        chapters: { rage: { name: "Rage" } },
        events: { "loot-drop": { inputs: { count: { type: "number", default: 1 } } } },
      }),
    });
    await expect(scenarios.run("boss")).rejects.toThrow("boss doesn't export run");
    const asked: unknown[] = [];
    running.ready({
      scenario: async (id, inputs) => asked.push([id, inputs]),
      action: async (id, inputs) => `${id} ${inputs.count}`,
    });
    await scenarios.run("boss", { hp: 30 });
    await scenarios.run("boss.rage");
    expect(asked).toEqual([
      ["boss", { hp: 30 }],
      ["boss.rage", { hp: 100 }],
    ]);
    expect(await actions.run("boss:loot-drop", {})).toEqual({
      ok: true,
      message: "boss:loot-drop 1",
    });
  });
});

describe("Running", () => {
  it("is up once the engine has what a new game must know first", async () => {
    const running = new Running();
    const told: string[] = [];
    running.onReady(async () => {
      await Promise.resolve();
      told.push("numbers");
    });
    const up = running.up.then(() => told.push("up"));
    running.ready({});
    await up;
    expect(told).toEqual(["numbers", "up"]);
  });
});
