import { describe, expect, it } from "vitest";
import type { PlayerStore, RetentionEvent } from "./retention";
import { Retention } from "./retention";
import { runningTests, variantFor } from "./splitTests";
import { StripRecorder } from "./strip";

function memory(): PlayerStore {
  const kept = new Map<string, string>();
  return {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  };
}

const jump = { id: "jump", config: "player", variants: ["base", "floaty"] };

describe("retention marks", () => {
  it("records a step once per player and every level mark, in one session", () => {
    const store = memory();
    let clock = 0;
    const retention = new Retention({ record: true, store, now: () => 5, clock: () => clock });
    const heard: RetentionEvent[] = [];
    retention.step("first-win");
    clock = 1000;
    retention.onEvents((_, events) => void heard.push(...events));
    retention.step("first-win");
    retention.hold(true);
    clock = 9000;
    retention.level("forest-1").start();
    expect(heard.map((e) => [e.type, e.id, e.outcome, e.playMs])).toEqual([
      ["session", undefined, undefined, 0],
      ["step", "first-win", undefined, 0],
      ["level", "forest-1", "start", 1000],
    ]);
    // The same browser is the same player, who was here before.
    const again = new Retention({ record: true, store });
    expect(again.playerId).toBe(retention.playerId);
    const later: RetentionEvent[] = [];
    again.onEvents((_, events) => void later.push(...events));
    again.step("first-win");
    expect(later).toEqual([]);
    again.newPlayer();
    expect(again.playerId).not.toBe(retention.playerId);
  });

  it("records nothing in the game players get", () => {
    const retention = new Retention({ record: false, store: memory() });
    const heard: RetentionEvent[] = [];
    retention.step("first-win");
    retention.level("forest-1").start();
    retention.onEvents((_, events) => void heard.push(...events));
    expect(heard).toEqual([]);
  });

  it("gives a player their variant of each split test as a preset", () => {
    const store = memory();
    store.setItem("retention.player", "p1");
    const used: [string, string][] = [];
    const presets = {
      preset: (config: string, name: string) => used.push([config, name]) > 0,
      presets: () => Object.fromEntries(used),
    };
    const always = { ...jump, variants: ["floaty", "floaty"] };
    const retention = new Retention({ record: true, store, tests: [always] });
    retention.splitTests(presets);
    expect(used).toEqual([["player", "floaty"]]);
    const heard: RetentionEvent[] = [];
    retention.onEvents((_, events) => void heard.push(...events));
    retention.step("a");
    expect(heard[0]).toMatchObject({
      type: "session",
      presets: { player: "floaty" },
      variants: { jump: "floaty" },
    });
  });
});

describe("split tests", () => {
  it("reads the running ones", () => {
    const tests = runningTests({ tests: [jump, { ...jump, id: "old", status: "stopped" }] });
    expect(tests).toEqual([jump]);
  });

  it("puts a player in the same variant every time, and players in both", () => {
    const got = Array.from({ length: 200 }, (_, i) => variantFor(`p${i}`, jump));
    expect(got).toEqual(Array.from({ length: 200 }, (_, i) => variantFor(`p${i}`, jump)));
    const base = got.filter((v) => v === "base").length;
    expect(base).toBeGreaterThan(60);
    expect(base).toBeLessThan(140);
  });
});

describe("the last seconds of a player who left", () => {
  it("are kept only when they didn't get further", () => {
    let t = 0;
    const strip = new StripRecorder(
      () => t,
      () => "data:image/jpeg;base64,x",
    );
    for (let i = 0; i < 100; i++) {
      t += 500;
      strip.frame({} as HTMLCanvasElement);
    }
    strip.mark("level", "l2", "start");
    strip.input({ kind: "down", x: 0.5, y: 0.5 });
    const last = strip.take("s", 1000);
    expect(last?.at).toBe("level:l2");
    // Only the last 30 s.
    expect(last?.frames.length).toBeLessThanOrEqual(61);
    strip.mark("level", "l2", "done");
    expect(strip.take("s", 1000)).toBeUndefined();
  });
});
