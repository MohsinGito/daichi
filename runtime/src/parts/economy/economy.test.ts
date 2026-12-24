import { describe, expect, it } from "vitest";
import type { Json } from "../../content/json";
import { Curve, Economy, parseCsv } from "./economy";

/** The economy folder's files, by name. */
const files: Record<string, Json> = {
  currencies: {
    $schema: "x",
    currencies: [
      { id: "gold", name: "Gold", kind: "soft", start: 100 },
      { id: "gems", name: "Gems", kind: "hard", start: 20 },
      { id: "xp", kind: "xp" },
    ],
  },
  sources: {
    sources: [
      { id: "level.complete", gives: { gold: 50, xp: 120 } },
      { id: "daily.login", currency: "gems", amount: 5 },
      { id: "daily.login", currency: "gold", amount: 10 },
      { id: "boss", gold: 200, gems: 2, TbNote: "a reference column" },
      { id: "chapter.chest", curve: "chapter-reward" },
    ],
  },
  sinks: {
    sinks: [
      { id: "sword.upgrade", curve: "upgrade-cost", currency: "gold" },
      { id: "energy.refill", costs: { gems: 10 } },
    ],
  },
  unlocks: {
    unlocks: [
      { id: "arena", track: "level", at: 12 },
      { id: "guild", track: "level", at: 12 },
      { id: "raids", track: "chapter", at: 3 },
    ],
  },
  tuning: { tuning: [{ id: "enemy.hp", value: 100, min: 10, max: 1000 }] },
  skus: 'id,gems,price\ngems_100,100,0.99\n"big, pack",1200,9.99\n',
};
const curves = {
  "upgrade-cost": "level,cost\n1,100\n2,200\n4,800\n",
  "chapter-reward": "chapter,gold,gems\n1,500,5\n2,900,8\n",
  "player-xp": "level,xp\r\n1,100\r\n2,180\r\n3,300\r\n",
};

function setup() {
  const now = { files: { ...files }, curves: { ...curves } };
  const issues: string[] = [];
  const eco = new Economy(
    () => now.files,
    () => now.curves,
    (message) => issues.push(message),
  );
  return { eco, issues, now };
}

describe("Economy", () => {
  it("reads amounts in every shape and adds rows with the same id", () => {
    const { eco, issues } = setup();
    expect(eco.start()).toEqual({ gold: 100, gems: 20 });
    expect(eco.reward("level.complete")).toEqual({ gold: 50, xp: 120 });
    expect(eco.reward("daily.login")).toEqual({ gems: 5, gold: 10 });
    expect(eco.reward("boss")).toEqual({ gold: 200, gems: 2 });
    expect(eco.reward("chapter.chest", { level: 2 })).toEqual({ gold: 900, gems: 8 });
    expect(eco.cost("sword.upgrade", { level: 3 })).toEqual({ gold: 500 });
    expect(eco.cost("sword.upgrade")).toEqual({ gold: 100 });
    expect(eco.afford("energy.refill", { gems: 10 })).toBe(true);
    expect(eco.afford("energy.refill", { gems: 9 })).toBe(false);
    expect(issues).toEqual([]);
  });

  it("reads curves, unlocks, tuning and other tables", () => {
    const { eco, issues } = setup();
    const xp = eco.curve("player-xp");
    expect(xp.columns).toEqual(["xp"]);
    expect([xp.first, xp.last]).toEqual([1, 3]);
    expect(xp.at(0)).toBe(100);
    expect(xp.at(2.5)).toBe(240);
    expect(xp.at(9)).toBe(300);
    expect(xp.sum(2)).toBe(280);
    expect([xp.find(99), xp.find(100), xp.find(279), xp.find(10_000)]).toEqual([0, 1, 1, 3]);
    expect(xp.points()).toEqual([
      [1, 100],
      [2, 180],
      [3, 300],
    ]);

    expect(eco.unlocked("arena", { level: 11 })).toBe(false);
    expect(eco.unlocked("arena", { level: 12 })).toBe(true);
    expect(eco.unlocked("raids", { level: 99 })).toBe(false);
    expect(eco.unlocksAt("level", 12).map((u) => u.id)).toEqual(["arena", "guild"]);

    expect(eco.tune("enemy.hp", 50)).toBe(100);
    expect(eco.rows("skus")).toEqual([
      { id: "gems_100", gems: 100, price: 0.99 },
      { id: "big, pack", gems: 1200, price: 9.99 },
    ]);
    expect(eco.row("skus", "big, pack")?.gems).toBe(1200);
    expect(issues).toEqual([]);
  });

  it("warns once per missing id and returns something safe", () => {
    const { eco, issues } = setup();
    expect(eco.reward("nope")).toEqual({});
    expect(eco.cost("nope")).toEqual({});
    expect(eco.afford("nope", { gold: 1e9 })).toBe(false);
    expect(eco.curve("nope").at(5)).toBe(0);
    expect(eco.unlocked("nope", { level: 1 })).toBe(false);
    expect(eco.tune("nope", 7)).toBe(7);
    expect(eco.tune("enemy.hp", "x")).toBe("x");
    expect(issues).toEqual([
      'economy has no source "nope" (economy/sources.json)',
      'economy has no sink "nope" (economy/sinks.json)',
      'economy has no sink "nope" (economy/sinks.json)',
      'economy has no curve "nope" (economy/curves/nope.csv)',
      'economy has no unlock "nope" (economy/unlocks.json)',
      'economy has no tuning knob "nope" (economy/tuning.json)',
      'tuning "enemy.hp" is 100, but the code expects a string',
    ]);
  });

  it("takes changed files and tells listeners", () => {
    const { eco, now } = setup();
    let changes = 0;
    eco.onChange(() => changes++);
    expect(eco.cost("sword.upgrade", { level: 2 })).toEqual({ gold: 200 });
    now.curves["upgrade-cost"] = "level,cost\n1,10\n2,20\n";
    now.files.tuning = { tuning: [{ id: "enemy.hp", value: 250 }] };
    eco.reload();
    expect(eco.cost("sword.upgrade", { level: 2 })).toEqual({ gold: 20 });
    expect(eco.tune("enemy.hp", 0)).toBe(250);
    expect(changes).toBe(1);
  });
});

describe("parseCsv and Curve", () => {
  it("handles quotes, CRLF and blank lines", () => {
    expect(parseCsv('a,b\n\n"x ""y""",2\r\n')).toEqual({
      columns: ["a", "b"],
      rows: [['x "y"', "2"]],
    });
  });

  it("sorts rows, skips bad ones and warns for an unknown column", () => {
    const warned: string[] = [];
    const c = new Curve("c", "day,a,b\n3,30,3\nx,1,1\n1,10,1\n", (m) => warned.push(m));
    expect(c.points("b")).toEqual([
      [1, 1],
      [3, 3],
    ]);
    expect(c.at(2, "a")).toBe(20);
    expect(c.at(2, "zzz")).toBe(20);
    expect(warned).toHaveLength(1);
    expect(new Curve("empty", "").at(4)).toBe(0);
  });
});
