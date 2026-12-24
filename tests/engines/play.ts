/** What Play does with a running game: every message it sends and everything the game answers. */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DaichiMessage } from "../../runtime/src/core/link";
import type { Server } from "./daichi.ts";
import type { Game } from "./game.ts";
import { HEARD } from "./parts.ts";
import { sleep, until } from "./wait.ts";
import { count, nodesOf, pictureKind, plain, rectOf, things } from "./words.ts";

/** Runs `act` and gives what the session then says in `field`, once it is newer. */
async function answer(
  game: Game,
  field: "ran" | "capture" | "take" | "applied",
  act: () => Promise<unknown>,
  ms = 15_000,
): Promise<Record<string, unknown> | undefined> {
  const said = () => game.daichi.session("game")?.[field] as { at: number } | null | undefined;
  const before = said()?.at;
  await act();
  return (await until(() => {
    const now = said();
    return now && now.at !== before ? now : undefined;
  }, ms)) as Record<string, unknown> | undefined;
}

const send = (game: Game, message: DaichiMessage) => game.daichi.send("game", message);

/** What Daichi reads in the game's files, as its command line says it. */
export async function files(game: Game, server: Server): Promise<object> {
  const says = ["content list", "config list", "scenario list", "action list", "check"].map(
    (command) => {
      const text = plain(game, server.command(command.split(" "), game.dir));
      return [
        command,
        text
          .replace(/ *\(\d+ ms\)/g, "")
          .split("\n")
          .filter(Boolean),
      ];
    },
  );
  return Object.fromEntries(says);
}

/** The page opened with Daichi, and without it. */
export async function joins(game: Game): Promise<object> {
  const log = game.daichi.proc.lines.find((l) => l.startsWith("[daichi]"));
  const joined = await game.goto(game.url());
  await game.frames(120);
  await game.settle();
  const s = game.daichi.session("game");
  const errors = [...game.page.errors];
  await game.goto(game.address, "nobody", 3000);
  const alone = await game.read(
    `({ game: Boolean(document.querySelector("canvas")), link: "__daichi_live_link__" in window })`,
  );
  return {
    "Daichi starts it with its link": log ? plain(game, log) : false,
    joined,
    hello: { engine: s?.engine, version: s?.version, mode: s?.mode },
    status: s?.status ?? null,
    "says its frames a second": Boolean(s?.perf),
    // Moments are listed as their files load, so in any order.
    "Scenarios it lists": ((s?.scenarios ?? []) as { id: string }[]).toSorted((a, b) =>
      a.id.localeCompare(b.id),
    ),
    "page errors": errors.map((e) => plain(game, e)),
    "opened without Daichi": alone,
    "page errors without Daichi": game.page.errors.map((e) => plain(game, e)),
  };
}

export async function consoleLines(game: Game): Promise<object> {
  await game.open();
  await game.daichi.rpc("link.clear", { project: game.daichi.project.id, session: "game" });
  await game.page.eval(`(() => {
    console.log("a line", { a: 1 }, [2]);
    console.info("info");
    console.warn("careful");
    console.error("wrong", new Error("inside"));
    setTimeout(() => { throw new Error("a crash"); });
    Promise.reject(new Error("a promise"));
  })()`);
  await game.settle();
  return (game.daichi.session("game")?.logs ?? []).map((l) => ({
    level: l.level,
    message: plain(game, l.message).split("\n")[0],
    "has a stack": Boolean(l.stack),
  }));
}

/** How fast the game's own time runs, per second of the page, to the nearest twentieth. */
async function pace(game: Game): Promise<unknown> {
  return game.read(`(async () => {
    const at = [${game.test.clock}, __clock.now()];
    await __clock.frames(90);
    return Math.round((20 * (${game.test.clock} - at[0])) / (__clock.now() - at[1])) / 20;
  })()`);
}

export async function transport(game: Game): Promise<object> {
  await game.open({ scenario: game.test.still });
  const out: Record<string, unknown> = { playing: await pace(game) };
  await game.pause();
  out.paused = { says: game.status()?.paused, pace: await pace(game) };
  const before = Number(await game.read(game.test.clock));
  for (let i = 0; i < 3; i++) await send(game, { type: "step" });
  await game.frames(30);
  const stepped = Number(await game.read(game.test.clock)) - before;
  out["three steps"] = { ms: Math.round(stepped), "then stands still": (await pace(game)) === 0 };
  await send(game, { type: "play" });
  await until(() => game.status()?.paused === false, 5000);
  out["playing again"] = await pace(game);
  for (const scale of [0.25, 2, 1]) {
    await send(game, { type: "timescale", scale });
    await game.frames(10);
    out[`speed ${scale}`] = await pace(game);
  }
  return out;
}

/** What the game says it shows, and what a click on a thing gives. */
export async function look(game: Game): Promise<object> {
  const out: Record<string, unknown> = {};
  for (const [scenario, names] of Object.entries(game.test.click))
    out[scenario] = await clicks(game, scenario, names);
  return out;
}

async function clicks(game: Game, scenario: string, names: string[]): Promise<object> {
  await game.open({ scenario });
  const before = game.daichi.session("game");
  await game.frames(60);
  await game.pause();
  const s = game.daichi.session("game");
  const picks: Record<string, unknown> = {};
  for (const name of names) {
    const node = nodesOf(s).find((n) => n.name.includes(name) && n.visible && rectOf(s, n.id));
    const r = node && rectOf(s, node.id);
    if (!r) {
      picks[name] = "isn't drawn";
      continue;
    }
    await send(game, { type: "pick", x: r.x + r.w / 2, y: r.y + r.h / 2 });
    await game.settle();
    const now = game.daichi.session("game");
    picks[name] = {
      gives: nodesOf(now).find((n) => n.id === now?.selected)?.name ?? null,
      "its values": now?.props ? Object.keys((now.props as never as Props).info.values) : null,
    };
  }
  return { things: things(s, before), lint: s?.lint ?? [], "clicking on": picks };
}

interface Props {
  id: string;
  info: { values: Record<string, unknown>; count: number };
}

/** The screens a game shows, once they have stayed the same for two seconds. */
async function screens(game: Game): Promise<string[]> {
  let now = "";
  let since = Date.now();
  await until(() => {
    const next = JSON.stringify(game.status()?.layouts ?? []);
    if (next !== now) [now, since] = [next, Date.now()];
    return Date.now() - since > 2000;
  }, 15_000);
  return JSON.parse(now);
}

/** Every Scenario on a page of its own, as Play and as Scene view open it, then as a jump. */
export async function scenarios(game: Game): Promise<object> {
  const out: Record<string, unknown> = {};
  const list = game.daichi.part("scenarios").scenarios;
  const jumped = new Map<string, unknown>();
  await game.open();
  for (const { id } of list) {
    const since = Date.now();
    await send(game, { type: "scenario", id });
    const done = await game.opened("game", since);
    jumped.set(id, { ok: done?.ok ?? null, screens: await screens(game) });
  }
  for (const { id, name, link, problems, inputs, quickJump, chapterOf } of list) {
    const ok = await game.open({ session: "scene", scenario: id, edit: true });
    const s = game.daichi.session("scene");
    const numbers = Object.keys(s?.watches ?? {});
    out[id] = {
      name,
      link,
      problems,
      ...(inputs && Object.keys(inputs).length ? { inputs: Object.keys(inputs) } : {}),
      ...(quickJump ? { quickJump } : {}),
      ...(chapterOf ? { chapterOf } : {}),
      "on a fresh page": { ok, status: tidyStatus(s?.status), things: count(s) },
      ...(numbers.length ? { "live numbers": numbers } : {}),
      "as a jump": jumped.get(id),
    };
  }
  const { inputs } = game.test;
  if (inputs) {
    await game.open({ scenario: inputs.scenario, inputs: inputs.inputs });
    out["with inputs"] = {
      set: inputs.inputs,
      "the game has": await game.read(inputs.read),
    };
  }
  await game.open();
  const since = Date.now();
  await send(game, { type: "scenario", id: "no-such-scenario" });
  out["one that isn't there"] = { ok: (await game.opened("game", since))?.ok ?? null };
  return out;
}

function tidyStatus(status: unknown): unknown {
  if (!status || typeof status !== "object") return status ?? null;
  const { type: _, ...rest } = status as Record<string, unknown>;
  return rest;
}

export async function actions(game: Game): Promise<object> {
  const out: Record<string, unknown> = {};
  const run = (id: string, inputs: object) =>
    game.daichi
      .rpc("action.run", { project: game.daichi.project.id, id, inputs: inputs as never })
      .then(
        (r) => r.message,
        (e: Error) => `error: ${plain(game, e.message)}`,
      );
  for (const a of game.daichi.part("actions").actions) {
    const defaults = Object.fromEntries(
      Object.entries(a.inputs ?? {}).map(([key, input]) => [key, (input as Input).default]),
    );
    await game.open({ scenario: game.test.still });
    const answered = { "with its boxes filled in": await run(a.id, defaults) };
    if (!Object.keys(defaults).length) {
      out[a.id] = { name: a.name, answered: answered["with its boxes filled in"] };
      continue;
    }
    await game.open({ scenario: game.test.still });
    out[a.id] = { name: a.name, ...answered, "with nothing filled in": await run(a.id, {}) };
  }
  const ran = await answer(game, "ran", () =>
    send(game, { type: "action", id: "no-such-action", inputs: {} }),
  );
  out["one that isn't there"] = { ok: ran?.ok ?? null, message: ran?.message ?? null };
  return out;
}

interface Input {
  default?: unknown;
}

/** One knob: dragged, reset, saved, then its file changed by somebody else. */
export async function configs(game: Game): Promise<object> {
  const { knob } = game.test;
  const files = game.daichi.part("configs").files;
  const list = Object.fromEntries(files.map((f) => [f.id, f.knobs.map((k) => k.path)]));
  if (!knob) return { list };
  const config = files.find((f) => f.id === knob.config);
  const found = config?.knobs.find((k) => k.path === knob.path);
  if (!config || !found) return { list, "the knob": "isn't there" };
  const project = game.daichi.project.id;
  const disk = game.file(config.file);
  const text = readFileSync(disk, "utf8");
  const onDisk = () =>
    found.pointer
      .split("/")
      .slice(1)
      .reduce((v, key) => v?.[key], JSON.parse(readFileSync(disk, "utf8")));
  await game.open({ scenario: game.test.still });
  await game.page.eval("window.__same = true");
  const step = async (act: () => Promise<unknown>) => {
    const applied = await answer(game, "applied", act, 3000);
    await game.settle();
    const { unsaved } = game.daichi.part("edits");
    return {
      "the game uses": await game.read(knob.read),
      "it said": applied ? { level: applied.level, files: applied.files } : null,
      "on disk": onDisk(),
      unsaved,
      "same page": await game.read("window.__same === true"),
    };
  };
  const drag = () =>
    game.daichi.rpc("content.patch", {
      project,
      file: config.file,
      label: knob.path,
      draft: true,
      ops: [{ op: "replace", path: found.pointer, value: knob.value }] as never,
    });
  const { config: _, value: __, ...shown } = found;
  const out = {
    list,
    knob: shown,
    "at first": await game.read(knob.read),
    dragged: await step(drag),
    "after Reset": await step(() => game.daichi.rpc("edits.reset", { project })),
    "dragged again": await step(drag),
    "after Save": await step(() => game.daichi.rpc("edits.save", { project })),
    "after undo": await step(() => game.daichi.rpc("content.undo", { project })),
    "after redo": await step(() => game.daichi.rpc("content.redo", { project })),
    "its file changed on disk": await step(async () => writeFileSync(disk, text)),
  };
  await game.daichi.rpc("edits.reset", { project });
  writeFileSync(disk, text);
  return out;
}

/** Pictures and clips for Studio. */
export async function captures(game: Game): Promise<object> {
  const saved = (note: Record<string, unknown> | undefined) => {
    if (!note) return "no answer";
    const { path, error, kind, name } = note as Record<string, string>;
    if (!path) return { name, kind, error };
    const bytes = readFileSync(game.file(path));
    return { name, kind, path, file: pictureKind(bytes), "not empty": bytes.length > 10_000 };
  };
  await game.open({ scenario: game.test.still });
  const shot = await answer(game, "capture", () => send(game, { type: "capture", name: "shot" }));
  const clip = await answer(game, "capture", async () => {
    await send(game, { type: "record", action: "start", name: "clip" });
    await game.frames(60);
    await send(game, { type: "record", action: "mark", name: "clip", label: "here" });
    await send(game, { type: "record", action: "pause", name: "clip" });
    await game.frames(20);
    await send(game, { type: "record", action: "resume", name: "clip" });
    await game.frames(60);
    await send(game, { type: "record", action: "stop", name: "clip" });
  });
  await game.pause();
  const still = await answer(
    game,
    "capture",
    () => send(game, { type: "capture", name: "paused" }),
    5000,
  );
  const live = join(game.dir, ".daichi/local/scenarios");
  return {
    picture: saved(shot),
    clip: saved(clip),
    "picture while paused": saved(still),
    "Scenario pictures it sent": existsSync(live)
      ? readdirSync(live)
          .filter((f) => f.endsWith(".live.png"))
          .sort()
      : [],
  };
}

/** What the player did, recorded and played back; a moment; a restart. */
export async function more(game: Game): Promise<object> {
  await game.open({ scenario: game.test.still });
  const out: Record<string, unknown> = {};
  await send(game, { type: "scenario", id: game.test.still });
  await game.settle();
  await game.page.key(...game.test.press);
  await game.frames(10);
  const take = await answer(game, "take", () => send(game, { type: "take" }));
  const events = (take?.events ?? []) as { type?: string }[];
  out.take = { scenario: take?.scenario ?? null, "has events": events.length > 0 };
  if (take) {
    await game.page.eval(`addEventListener("keydown", (e) => (window.__pressed = e.code), true)`);
    await send(game, { type: "replay", take: take as never });
    await game.frames(180);
    out["replay presses"] = await game.read("window.__pressed ?? null");
  }
  if (game.test.moment) {
    // A jump starts a new take; what happens after the moment is in it.
    const since = Date.now();
    await send(game, { type: "scenario", id: game.test.still });
    await game.opened("game", since);
    await game.settle();
    const shown = () => things(game.daichi.session("game")).length;
    const was = shown();
    await game.read(HEARD);
    await send(game, { type: "moment", id: game.test.moment });
    await game.frames(12);
    const now = await answer(game, "take", () => send(game, { type: "take" }));
    await game.pause();
    out["a moment played"] = {
      "the take notes": now?.happened ?? null,
      "things more in the picture": shown() - was,
      "sounds heard": await game.read("window.__heard"),
    };
    await send(game, { type: "play" });
  }
  // Where a thing is, to click there once everything has been made again.
  const [name] = game.test.click[game.test.still] ?? [];
  const shown = game.daichi.session("game");
  const r = rectOf(shown, nodesOf(shown).find((n) => n.name.includes(name ?? ""))?.id ?? "");
  await game.read(game.test.clock);
  await game.frames(60);
  const clock = Number(await game.read(game.test.clock));
  await game.page.eval("window.__same = true");
  await send(game, { type: "restart-scene" });
  // A game that can't restart a scene loads its page again.
  await sleep(1000);
  const now = await until(async () => Number(await game.read(game.test.clock)), 10_000);
  out["restart-scene"] = {
    "starts its time over": now !== undefined && now < clock + 500,
    "in the same page": (await game.read("window.__same")) === true,
  };
  if (r) {
    await send(game, { type: "pick", x: r.x + r.w / 2, y: r.y + r.h / 2 });
    await game.settle();
    const s = game.daichi.session("game");
    out["a click after it"] = {
      "selects something": Boolean(s?.selected),
      "that the list has": nodesOf(s).some((n) => n.id === s?.selected),
      "objects its line has made": (s?.props as never as Props | null)?.info.count ?? null,
    };
  }
  out["page errors"] = game.page.errors.map((e) => plain(game, e));
  return out;
}

/** A picture is drawn again on disk while the game shows it. */
async function repainted(
  game: Game,
  { file, by, read }: NonNullable<Game["test"]["image"]>,
): Promise<object> {
  const picture = readFileSync(game.file(file));
  await game.page.eval("window.__same = true");
  const was = await game.read(read);
  writeFileSync(game.file(file), readFileSync(game.file(by)));
  const now = await until(async () => {
    const width = await game.read(read);
    return width !== was && width;
  }, 10_000);
  const same = (await game.read("window.__same")) === true;
  writeFileSync(game.file(file), picture);
  return { "its width": [was, now ?? was], "in the same page": same };
}

/** The game's code and pictures change on disk, and the game is built. */
export async function changes(game: Game): Promise<object> {
  await game.open({ scenario: game.test.still });
  const code = game.file(game.test.code);
  const text = readFileSync(code, "utf8");
  const write = async (now: string) => {
    await game.page.eval("window.__same = true");
    writeFileSync(code, now);
    const fresh = await until(async () => (await game.read("window.__same")) === undefined, 10_000);
    const { connected, engine } =
      (await until(() => {
        const s = game.daichi.session("game");
        return s?.connected && s.engine ? s : undefined;
      }, 15_000)) ?? {};
    await game.settle();
    return { "the page reloads": Boolean(fresh), "it joins again": Boolean(connected && engine) };
  };
  const { image } = game.test;
  const painted = image && (await repainted(game, image));
  const changed = await write(`${text}\n// changed\n`);
  await write(text);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  execFileSync(npm, ["run", "build"], { cwd: game.web, stdio: "pipe" });
  const files = readdirSync(join(game.web, "dist"), { recursive: true, encoding: "utf8" });
  const holds = (word: string) =>
    files.some(
      (f) =>
        /\.(js|html|css)$/.test(f) &&
        readFileSync(join(game.web, "dist", f), "utf8").includes(word),
    );
  return {
    ...(painted && { "a picture changed": painted }),
    "code changed": changed,
    "the game's own build holds Daichi's link": holds("__daichi_live_link__"),
    "the game's own build names .daichi": holds(".daichi/"),
  };
}
