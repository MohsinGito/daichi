/**
 * What `join` starts: every part of Daichi's side in the page, and what each of Daichi's messages
 * sets off. The engine only says where things are (`hooks.ts`).
 */
import type { Content } from "@daichi/runtime/content/content";
import {
  BUILT_EVENT,
  type Built,
  type BuiltLayer,
  FILE_EVENT,
  PLAY_EVENT,
  type PlayAsk,
} from "@daichi/runtime/content/dev";
import { type Json, type JsonObject, obj } from "@daichi/runtime/content/json";
import { recordPlayer } from "@daichi/runtime/parts/retention/playtest";
import { type ActionFiles, Actions } from "./actions";
import { installBot } from "./bot";
import { answerCaptures } from "./capture";
import { installCheck } from "./check";
import { Editing } from "./editing";
import { clock, output, sound } from "./head";
import type { Daichi, Engine, Point } from "./hooks";
import { putInto } from "./inPlace";
import { Link } from "./link";
import { Look } from "./look";
import type { DaichiMessage, MomentAt } from "./messages";
import { Opener } from "./open";
import { DaichiPage } from "./page";
import { onPart } from "./parts";
import { reportPerf } from "./perf";
import { attempt, Running } from "./running";
import { type ScenarioFiles, Scenarios } from "./scenarios";
import { happened, played } from "./take";
import { GameTime } from "./time";
import { makeKit } from "./toolkit";
import { trace } from "./trace";
import { watches } from "./watches";

export interface GameFiles {
  content: Content;
  /** Content files that are the very objects the game's own code imported. */
  imported: Record<string, Json>;
  scenarios: ScenarioFiles;
  actions: ActionFiles;
  /** Settles when this game's own side of the link has run. */
  side: Promise<unknown>;
}

export function joinGame(engine: Engine, files: GameFiles): Daichi {
  const page = new DaichiPage(files.content);
  const { mode } = page;
  const running = new Running(files.side);
  const link = new Link(mode.link);
  link.tell({ type: "hello", engine: engine.id, version: engine.version, mode: mode.mode });
  output.onLine((line) => link.send({ type: "log", ...line }));

  const time = new GameTime(running);
  const kit = () =>
    makeKit({
      canvas: () => running.canvas,
      busy: async () => (await running.ask("busy")) ?? false,
      point: (thing) => attempt("point", () => running.hooks.point?.(thing)),
      watch: (name, read, options) => watches.add(name, read, options),
    });
  const actions = new Actions(files.actions, running, kit);
  const scenarios = new Scenarios(files.scenarios, running, actions, kit);
  const look = new Look(link, page, running, time, scenarios, watches);
  const editing = new Editing(link, page, running, time, look);
  const opener = new Opener(link, page, running, time, scenarios, look, editing);

  keepFiles(page, link, running, files.imported);
  noteWhatPlays();
  giveConfigs(page, running);
  reportPerf(link, running, time);
  answerCaptures(link, running, time);
  installCheck(scenarios, running);
  Object.defineProperty(globalThis.__daichiHead, "game", {
    configurable: true,
    get: () => running.hooks.game,
  });
  if (mode.bot) installBot(scenarios, files.scenarios);
  else if (!page.alone) reportPlayer(link);
  // Scene view never plays a game's sound: only Play does.
  if (mode.edit) sound.silence();
  trace.onTrace((t) => link.send({ type: "scenario-trace", ...t }));

  /** What needs the game waits for it, in the order it came. */
  const on = <T extends DaichiMessage["type"]>(
    type: T,
    run: (msg: Extract<DaichiMessage, { type: T }>) => unknown,
  ) =>
    link.on(type, async (msg) => {
      await running.up;
      await run(msg);
    });
  const paused = (is: boolean) => {
    time.pause(is);
    return look.now();
  };
  on("pause", () => paused(true));
  on("play", () => paused(false));
  on("step", () => time.step().then(() => look.now()));
  on("timescale", (m) => time.speed(m.scale));
  on("scenario", (m) => opener.pick(m.id, m.inputs));
  on("replay", (m) => opener.play(m.take));
  on("action", async (m) => {
    const said = await time.untilDone(actions.run(m.id, m.inputs ?? {}));
    link.send({ type: "action-done", id: m.id, ...said });
    editing.look();
  });
  on("patch", (m) => page.patch(m.file, m.ops));
  on("asset", async (m) => {
    if (!running.hooks.asset) return location.reload();
    await Promise.all(m.files.map((file) => running.ask("asset", file)));
    editing.look();
  });
  on("code-set", async (m) => {
    for (const { id, source } of look.things)
      if ("code" in source && source.code === m.site && (!m.id || m.id === id))
        for (const [key, value] of Object.entries(m.values))
          await running.ask("set", id, key, value);
    editing.look();
  });
  on("state", (m) => {
    const data = page.states(m.layout)[m.state];
    const { content } = running.hooks;
    for (const screen of attempt("content.screens", () => content?.screens()) ?? [])
      if (screen.id === m.layout) screen.show((data ?? {}) as JsonObject);
    editing.look();
  });
  on("moment", (m) => playMoment(running, m.id, m.at));

  if (!page.alone) void opener.address();
  // Without Daichi on the other end the page is only pictured: the file as it is, without handles.
  else if (mode.link) void running.up.then(() => editing.begin());

  return {
    page,
    ready: (hooks) => running.ready(hooks),
    log: (level, message) => link.send({ type: "log", level, message }),
    error: (message, stack) =>
      link.send({ type: "log", level: "error", message, ...(stack ? { stack } : {}) }),
  };
}

/** `player` for `/src/player.tuning.json`. */
function configId(file: string): string | undefined {
  return /([^/]+)\.tuning\.json$/.exec(file)?.[1];
}

/**
 * The game's content files as they change: an edit in Daichi, or a file saved on disk. The game's
 * own loader and parts take each in place, or the engine does (`config`), or the numbers go into the
 * object the game imported. What the game reads some other way it only has after a new start, so the
 * page loads again once such a file is saved.
 */
function keepFiles(
  page: DaichiPage,
  link: Link,
  running: Running,
  imported: Record<string, Json>,
): void {
  const missed = new Set<string>();
  page.onChange((files) => {
    for (const file of files) {
      const detail = { file, json: structuredClone(page.fileJson(file) ?? null) };
      let taken = !dispatchEvent(new CustomEvent(FILE_EVENT, { detail, cancelable: true }));
      if (!taken && configId(file)) {
        const [old, now] = [obj(imported[file]), obj(detail.json)];
        if (old && now) putInto(old, now);
        taken = !!running.hooks.config || !!(old && now);
      }
      if (taken) missed.delete(file);
      else missed.add(file);
    }
  });
  const same = (a: Json | null | undefined, b: Json | null) =>
    JSON.stringify(a ?? null) === JSON.stringify(b);
  link.on("reload", ({ files, saved }) => {
    const changed = Object.entries(files).filter(
      ([file, json]) => !same(page.fileJson(file), json),
    );
    if (changed.length > 0) {
      page.resetIssues();
      page.reload(Object.fromEntries(changed));
    }
    if (saved && !page.alone && Object.keys(files).some((file) => missed.has(file)))
      location.reload();
  });
  link.on("reload-page", () => location.reload());
}

/**
 * What the game's own loader and sound part say they play, and its `<audio>` files by name
 * (`jump` for `/sfx/jump.ogg?v=2`): the same in every engine.
 */
function noteWhatPlays(): void {
  sound.onPlay((address) => {
    const [name] = /[^/]+(?=\.\w+$)/.exec(address.replace(/[?#].*/, "")) ?? ["?"];
    happened.note(`sound:${name}`);
  });
  addEventListener(BUILT_EVENT, (e) => {
    const { kind, id, object } = (e as CustomEvent<Built>).detail;
    if (kind === "sound") happened.note(`sound:${id}`);
    else if (kind === "feel") {
      trace.moment(id);
      happened.note(`moment:${id}`);
    } else if (kind === "layer") {
      const { label, of } = object as BuiltLayer;
      played.note("layer", id, label, of);
    }
  });
}

/** The numbers of a game that can't import them: all of them when it is up, then what changes. */
function giveConfigs(page: DaichiPage, running: Running): void {
  const give = (id: string) => {
    const values = obj(page.content.configs[id]?.values);
    return values && running.ask("config", id, values);
  };
  running.onReady(() => Promise.all(Object.keys(page.content.configs).map(give)));
  page.onChange((files) => {
    for (const file of files) {
      const id = configId(file);
      if (id) void give(id);
    }
  });
}

/** What the game's retention part marks while its maker plays. */
function reportPlayer(link: Link): void {
  onPart("retention", (retention) => {
    recordPlayer(retention, (play) => {
      if ("strip" in play) link.send({ type: "retention-strip", ...play });
      else link.send({ type: "retention", ...play });
    });
    link.on("retention-new-player", () => retention.newPlayer());
  });
}

/** The game plays it itself, with its own sound; on Daichi's stage there is only the stage. */
function playMoment(running: Running, id: string, at: MomentAt | undefined): void {
  const { content } = running.hooks;
  const { corner } = running;
  const inCanvas = (p: Point) => ({ x: p.x - corner.x, y: p.y - corner.y });
  const place = attempt("content.place", () =>
    content?.place(at && !("node" in at) ? inCanvas(at) : at),
  );
  const detail: PlayAsk = { id, ...place };
  if (dispatchEvent(new CustomEvent(PLAY_EVENT, { detail, cancelable: true })))
    attempt("content.play", () => content?.play(detail));
}

/** Vite's client in the page waits for a timer before it loads the page again; a held one never comes. */
export function reloadWhileHeld(): void {
  if (clock.held) location.reload();
}
