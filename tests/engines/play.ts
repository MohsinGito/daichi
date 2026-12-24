/** What Play does with a running game: every message it sends and everything the game answers. */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import type { DaichiMessage } from "@daichi/kit/messages";
import type { Server } from "./daichi.ts";
import type { Game, Opened } from "./game.ts";
import { HEARD } from "./parts.ts";
import { sleep, until } from "./wait.ts";
import { count, nodesOf, pictureKind, plain, rectOf, things } from "./words.ts";

/** Runs `act` and gives what the session then says in `field`, once it is newer. */
async function answer(
  game: Game,
  field: "ran" | "capture" | "take",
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
  const [started] = game.daichi.proc.lines;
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
    "Daichi starts it with": plain(game, started ?? ""),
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
    Promise.reject(new Error("a promise"));
    // A while after it, or a busy PC changes their order.
    setTimeout(() => { throw new Error("a crash"); }, 100);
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
    const at = [await ${game.test.clock}, __clock.now()];
    await __clock.frames(90);
    return Math.round((20 * (await ${game.test.clock} - at[0])) / (__clock.now() - at[1])) / 20;
  })()`);
}

export async function transport(game: Game): Promise<object> {
  await game.open({ scenario: game.test.still });
  await game.go();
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
  await send(game, { type: "outlines", all: true });
  await game.settle();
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
      "its values": now?.props ? (now.props as never as Props).fields.map((f) => f.key) : null,
    };
  }
  return { things: things(s, before), lint: s?.lint ?? [], "clicking on": picks };
}

interface Props {
  id: string;
  fields: { key: string; value: unknown }[];
}

/** Jumps to a Scenario in the running game, up to where the test holds it; how that went. */
async function jump(game: Game, id: string): Promise<Opened | undefined> {
  const since = Date.now();
  await send(game, { type: "scenario", id });
  const done = await game.opened("game", id, since);
  if (done?.ok) await game.stops();
  await game.settle();
  return done;
}

/** Every Scenario on a page of its own, as Play and as Scene view open it, then as a jump. */
export async function scenarios(game: Game): Promise<object> {
  const out: Record<string, unknown> = {};
  const list = game.daichi.part("scenarios").scenarios;
  const jumped = new Map<string, unknown>();
  await game.open();
  for (const { id } of list) {
    const done = await jump(game, id);
    jumped.set(id, { ok: done?.ok ?? null, screens: game.status()?.layouts });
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
    await game.open({ scenario: inputs.scenario });
    const first = await game.read(inputs.read);
    await game.open({ scenario: inputs.scenario, inputs: inputs.inputs });
    out["with inputs"] = {
      "nothing filled in": first,
      set: inputs.inputs,
      "the game has": await game.read(inputs.read),
    };
  }
  await game.open();
  const { ok, reason } = (await jump(game, "no-such-scenario")) ?? {};
  out["one that isn't there"] = { ok, reason };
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
    await act();
    await sleep(1500);
    const { unsaved } = game.daichi.part("edits");
    return {
      "the game uses": await game.read(knob.read),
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

/** A picture of one colour is a file of next to nothing for its size. */
function notEmpty(bytes: Buffer): boolean {
  const [, w, h] = /^PNG (\d+)x(\d+)/.exec(pictureKind(bytes)) ?? [];
  return bytes.length > (w ? (Number(w) * Number(h)) / 100 : 10_000);
}

/** Pictures and clips for Studio. */
export async function captures(game: Game): Promise<object> {
  const saved = (note: Record<string, unknown> | undefined) => {
    if (!note) return "no answer";
    const { path, error, kind, name } = note as Record<string, string>;
    if (!path) return { name, kind, error };
    const bytes = readFileSync(game.file(path));
    return { name, kind, path, file: pictureKind(bytes), "not empty": notEmpty(bytes) };
  };
  await game.open({ scenario: game.test.still });
  await game.go();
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

/**
 * What Daichi does in a page of its own: the play check, and pictures of a file, a Scenario and a
 * moment, where it moves the time itself. The first picture of each is kept in `to`.
 */
export async function films(game: Game, to: string): Promise<object> {
  const { still, moment } = game.test;
  const project = game.daichi.project.id;
  mkdirSync(to, { recursive: true });
  const film = async (what: string, times = {}) => {
    const off = { sheet: false, silhouette: false, xray: false, graph: false };
    const show = { what, ...times, ...off };
    const shown = await game.daichi.rpc("show.render", { project, show });
    const [first] = shown.frames;
    if (first)
      copyFileSync(resolve(game.dir, first.file), join(to, `show-${what.replace(":", "-")}.png`));
    return {
      frames: shown.frames.map(({ file, t }) => ({
        t,
        "not empty": notEmpty(readFileSync(resolve(game.dir, file))),
      })),
      numbers: shown.numbers,
    };
  };
  const checked = () => {
    const { scenarios } = game.daichi.part("scenarios");
    const { play, playProblems } = scenarios.find((s) => s.id === still) ?? {};
    return play === "not-checked" ? undefined : { play, problems: playProblems };
  };
  await game.daichi.rpc("scenario.check", { project, ids: [still] });
  const some = { from: 0.5, to: 1, frames: "3" };
  const files: Record<string, unknown> = {};
  for (const view of Object.keys(game.test.edit.views)) files[view] = await film(view);
  return {
    "the play check": (await until(checked, 60_000)) ?? "no answer",
    "a Scenario": await film(`scenario:${still}`, some),
    ...(moment ? { "a moment": await film(`moment:${moment}`, some) } : {}),
    files,
  };
}

/** What the player did, recorded and played back; a moment; the Scenario from the start again. */
export async function more(game: Game): Promise<object> {
  const { still, press, moment } = game.test;
  await game.open({ scenario: still });
  const first = things(game.daichi.session("game"));
  const out: Record<string, unknown> = {};
  await game.page.key(...press);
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
  await game.page.eval("window.__same = true");
  await jump(game, still);
  const again = things(game.daichi.session("game"));
  out["the Scenario again"] = {
    "in the same page": (await game.read("window.__same")) === true,
    "things it had before": first.length,
    "things it has now": again.length,
  };
  if (moment) {
    // A jump starts a new take; what happens after the moment is in it.
    await game.read(HEARD);
    await send(game, { type: "moment", id: moment });
    await game.frames(12);
    const now = await answer(game, "take", () => send(game, { type: "take" }));
    await game.settle();
    out["a moment played"] = {
      "the take notes": now?.happened ?? null,
      "things more in the picture": things(game.daichi.session("game")).length - again.length,
      "sounds heard": await game.read("window.__heard"),
    };
  }
  out["page errors"] = game.page.errors.map((e) => plain(game, e));
  return out;
}

/** What plays in the page when the game is paused, and in Scene view. */
export async function sounds(game: Game): Promise<object> {
  const start = `(async () => {
    const context = new AudioContext();
    const tone = context.createOscillator();
    tone.connect(context.destination);
    tone.start();
    const wav = new Uint8Array(44 + 80000);
    const at = new DataView(wav.buffer);
    const words = (from, text) => [...text].forEach((c, i) => at.setUint8(from + i, c.charCodeAt(0)));
    words(0, "RIFF"); at.setUint32(4, 36 + 80000, true); words(8, "WAVEfmt ");
    at.setUint32(16, 16, true); at.setUint16(20, 1, true); at.setUint16(22, 1, true);
    at.setUint32(24, 8000, true); at.setUint32(28, 8000, true); at.setUint16(32, 1, true);
    at.setUint16(34, 8, true); words(36, "data"); at.setUint32(40, 80000, true);
    const clip = new Audio(URL.createObjectURL(new Blob([wav], { type: "audio/wav" })));
    clip.loop = true;
    void clip.play();
    window.__sounds = { context, clip };
  })()`;
  /** Whether each goes on, over a while of the page. */
  const heard = async () => {
    await sleep(500);
    const now = "[__sounds.context.currentTime, __sounds.clip.currentTime]";
    const before = await game.page.eval<number[]>(now);
    await sleep(500);
    const after = await game.page.eval<number[]>(now);
    const [context, clip] = after.map((v, i) => v !== before[i]);
    return { "Web Audio": context, "an <audio>": clip };
  };
  await game.open({ scenario: game.test.still });
  await game.go();
  await game.page.eval(start);
  const playing = await heard();
  await game.pause();
  const paused = await heard();
  await send(game, { type: "play" });
  const again = await heard();
  await game.open({ session: "scene", scenario: game.test.still, edit: true });
  await game.page.eval(start);
  return { playing, paused, "playing again": again, "in Scene view": await heard() };
}

/** The game makes a new one of itself in the same page, as after a hot reload. */
export async function anotherGame(game: Game): Promise<object> {
  if (!game.test.end) return { skipped: "its page holds one game" };
  await game.open({ scenario: game.test.still });
  const first = things(game.daichi.session("game"));
  await game.page.eval(game.test.end);
  const main = game.test.main ?? "src/main.ts";
  // A game may wait for its files before it is there: time runs meanwhile.
  await game.go();
  await game.page.eval(`import("/${main}?again").then(() => undefined)`);
  await game.frames(120);
  const done = await jump(game, game.test.still);
  const again = things(game.daichi.session("game"));
  await game.pause();
  const [name = ""] = game.test.click[game.test.still] ?? [];
  const s = game.daichi.session("game");
  const r = rectOf(s, nodesOf(s).find((n) => n.name.includes(name))?.id ?? "");
  if (r) await send(game, { type: "pick", x: r.x + r.w / 2, y: r.y + r.h / 2 });
  await game.settle();
  const now = game.daichi.session("game");
  return {
    "opens a Scenario": done?.ok ?? null,
    "things the first had": first.length,
    "things it has": again.length,
    "a click gives": nodesOf(now).find((n) => n.id === now?.selected)?.name ?? null,
    pauses: { pace: await pace(game) },
    "page errors": game.page.errors.map((e) => plain(game, e)),
  };
}

/** Daichi ends and starts again while a game runs. */
export async function restarts(game: Game, server: Server): Promise<object> {
  await game.open({ scenario: game.test.still });
  await game.pause();
  await game.page.eval("window.__same = true");
  const says = () => {
    const s = game.daichi.session("game");
    return {
      connected: s?.connected ?? false,
      engine: s?.engine ?? null,
      status: tidyStatus(s?.status),
      things: things(s).length,
      outlines: Object.keys(s?.rects ?? {}).length,
      scenarios: s?.scenarios.length ?? 0,
      "live numbers": Object.keys(s?.watches ?? {}),
    };
  };
  const before = says();
  await server.restart();
  await game.daichi.connect();
  await game.joins();
  await game.settle();
  const after = says();
  const same = (await game.read("window.__same")) === true;
  await game.serve();
  const joined = await game.open({ scenario: game.test.still });
  return {
    before,
    after: JSON.stringify(after) === JSON.stringify(before) ? "the same" : after,
    "in the same page": same,
    "opens after its server started again": joined,
  };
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

/** Makes the game's release: with its own script, else as Daichi's Build does with its engine's. */
async function release(game: Game): Promise<void> {
  if (existsSync(join(game.web, "package.json"))) {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    execFileSync(npm, ["run", "build"], { cwd: game.web, stdio: "pipe" });
    return;
  }
  const project = game.daichi.project.id;
  const { id: target } = await game.daichi.rpc("build.target.create", { project, platform: "web" });
  const { status, error } = await game.daichi.rpc("build.run", { project, target, wait: true });
  if (status !== "ok") throw new Error(`the build ended ${status}: ${error}`);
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
  const changed = await write(`${text}\n${game.test.remark ?? "// changed"}\n`);
  await write(text);
  await release(game);
  const out = join(game.web, game.test.out ?? "dist");
  const files = readdirSync(out, { recursive: true, encoding: "utf8" });
  const holds = (word: string) =>
    files.some(
      (f) => /\.(js|html|css|pck)$/.test(f) && readFileSync(join(out, f), "latin1").includes(word),
    );
  return {
    ...(painted && { "a picture changed": painted }),
    "code changed": changed,
    "the game's own build holds Daichi's link": holds("__daichi_live_link__"),
    "the game's own build names .daichi": holds(".daichi/"),
  };
}
