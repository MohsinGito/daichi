/** Scene view in the real app: opening content alone, selecting, dragging, undo, saving, code edits. */
import { readFileSync, writeFileSync } from "node:fs";
import type { App } from "./app.ts";
import type { Game } from "./game.ts";
import { sleep, until } from "./wait.ts";
import { box, nodesOf, rectOf, things } from "./words.ts";

const DEVICE = "device=iphone-se&land=1";

/** What differs between two values, by pointer: `[before, after]`. */
function changed(a: unknown, b: unknown, at = ""): Record<string, [unknown, unknown]> {
  if (JSON.stringify(a) === JSON.stringify(b)) return {};
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return { [at]: [a, b] };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return Object.assign(
    {},
    ...[...keys].map((k) =>
      changed((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}/${k}`),
    ),
  );
}

/** The lines one text has and the other doesn't, when a line may come in between. */
function moved(a: string, b: string): string[] {
  const [was, now] = [a.split("\n"), b.split("\n")];
  return [
    ...was.filter((line) => !now.includes(line)).map((line) => `- ${line}`),
    ...now.filter((line) => !was.includes(line)).map((line) => `+ ${line}`),
  ];
}

/** The lines that differ between two texts of the same number of lines. */
function lines(a: string, b: string): string[] {
  const [was, now] = [a.split("\n"), b.split("\n")];
  return now.flatMap((line, i) =>
    line === was[i] ? [] : [`- ${was[i]?.trim()}`, `+ ${line.trim()}`],
  );
}

export async function edits(game: Game, app: App): Promise<object> {
  const { edit } = game.test;
  const out: Record<string, unknown> = {};
  for (const [ref, view] of Object.entries(edit.views)) {
    await app.go(`play/scene/${ref}?${DEVICE}`);
    const joined = await app.joined("scene");
    const s = game.daichi.session("scene");
    const seen: Record<string, unknown> = {
      joined,
      mode: s?.mode ?? null,
      things: things(s),
      errors: (s?.logs ?? [])
        .filter((l) => l.level === "error")
        .map((l) => l.message.split("\n")[0]),
    };
    if (joined) await app.letRun();
    if (joined && view.thing) Object.assign(seen, await change(game, app, view.thing, view.along));
    if (joined && view.also) seen[view.also] = await move(game, app, view.also);
    if (joined && edit.drop?.view === ref) seen.dropped = await drop(game, edit.drop.actor);
    if (joined && edit.state && ref === `ui:${edit.state.layout}`) {
      const before = things(s);
      await game.daichi.send("scene", { type: "state", ...edit.state });
      await game.settle();
      const after = things(game.daichi.session("scene"));
      seen[`state ${edit.state.state} changes`] = after.filter((l) => !before.includes(l));
    }
    out[ref] = seen;
  }
  if (!Object.keys(edit.views).length) out["without a file to open"] = await itself(game, app);
  if (edit.codeMade) out["made by code"] = await code(game, app, edit.codeMade);
  out["picked in the running game"] = await picked(game, app);
  return out;
}

/** Clicks a thing and drags it; then Reset, dragged again, undo, redo, the tools, and Save. */
async function change(game: Game, app: App, name: string, along?: number): Promise<object> {
  const project = game.daichi.project.id;
  const node = nodesOf(game.daichi.session("scene")).find((n) => n.name === name);
  if (node && "code" in node.source && node.source.code.includes("#"))
    return changeOwn(game, app, node, along);
  if (!node || !("file" in node.source)) return { [name]: "isn't a thing of a file" };
  const { file } = node.source;
  const disk = game.file(file);
  const text = readFileSync(disk, "utf8");
  const content = async () => (await game.daichi.rpc("content.get", { project, file })).value;
  const first = await content();
  const now = async () => ({
    changes: changed(first, await content()),
    outline: box(rectOf(game.daichi.session("scene"), node.id)),
    unsaved: game.daichi.part("edits").unsaved,
  });
  const out: Record<string, unknown> = { file, "at first": (await now()).outline };
  out.clicked = { selects: await app.click(name), "the Inspector shows": await app.inspector() };
  await app.drag(name, [48, 32], along);
  const label = game.daichi.part("edits").undo.at(-1)?.label ?? null;
  out.dragged = { ...(await now()), label };
  await game.daichi.rpc("edits.reset", { project });
  await sleep(700);
  out["after Reset"] = await now();
  if (await app.type("Position", "X", "7")) {
    out["X set to 7"] = await now();
    await game.daichi.rpc("edits.reset", { project });
    await sleep(700);
  }
  await app.drag(name, [48, 32], along);
  // Undo from the keyboard, while the canvas has the focus.
  await app.page.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "z",
    code: "KeyZ",
    windowsVirtualKeyCode: 90,
    modifiers: 2,
  });
  await sleep(700);
  out["dragged again, then Ctrl+Z"] = await now();
  await game.daichi.rpc("content.redo", { project });
  await sleep(700);
  out["after redo"] = await now();
  await game.daichi.rpc("edits.save", { project });
  await sleep(700);
  out["after Save, on disk"] = changed(JSON.parse(text), JSON.parse(readFileSync(disk, "utf8")));
  const tools: Record<string, unknown> = {};
  for (const key of ["e", "r", "t", "q", "w"]) {
    await app.page.key(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0));
    await sleep(400);
    tools[key] = game.daichi.session("scene")?.tool ?? null;
  }
  out["tools by key"] = tools;
  writeFileSync(disk, text);
  await sleep(900);
  return out;
}

/** The same for a thing in a scene file of the engine's own: that file, as text. */
async function changeOwn(
  game: Game,
  app: App,
  { id, name, source }: ReturnType<typeof nodesOf>[number],
  along?: number,
): Promise<object> {
  const place = "code" in source ? source.code : "";
  const disk = game.file(place.split("#")[0] ?? "");
  const text = readFileSync(disk, "utf8");
  const now = () => ({
    changes: moved(text, readFileSync(disk, "utf8")),
    outline: box(rectOf(game.daichi.session("scene"), id)),
  });
  const out: Record<string, unknown> = { place, "at first": now().outline };
  out.clicked = { selects: await app.click(name), "the Inspector shows": await app.inspector() };
  await app.drag(name, [48, 32], along);
  await sleep(700);
  out.dragged = { ...now(), label: game.daichi.part("edits").undo.at(-1)?.label ?? null };
  await game.daichi.rpc("content.undo", { project: game.daichi.project.id });
  await sleep(900);
  out["after undo"] = now();
  writeFileSync(disk, text);
  await sleep(900);
  return out;
}

/** Clicks another thing and drags it: what that selects and changes, until Reset. */
async function move(game: Game, app: App, name: string): Promise<object> {
  const project = game.daichi.project.id;
  const node = nodesOf(game.daichi.session("scene")).find((n) => n.name === name);
  if (!node || !("file" in node.source)) return { [name]: "isn't a thing of a file" };
  const { file } = node.source;
  const first = (await game.daichi.rpc("content.get", { project, file })).value;
  const selects = await app.click(name);
  await app.drag(name, [48, 32]);
  const { value } = await game.daichi.rpc("content.get", { project, file });
  await game.daichi.rpc("edits.reset", { project });
  await sleep(700);
  return { selects, changes: changed(first, value) };
}

/** Drops an actor in the middle of the view, as the shelf does. */
async function drop(game: Game, actor: string): Promise<object> {
  const names = () => nodesOf(game.daichi.session("scene")).map((n) => n.name);
  const before = names();
  await game.daichi.send("scene", { type: "drop", actor, x: 300, y: 300 });
  await until(() => names().length > before.length, 3000);
  await game.settle();
  const after = names();
  const undo = game.daichi.part("edits").undo.at(-1)?.label ?? null;
  await game.daichi.rpc("edits.reset", { project: game.daichi.project.id });
  await game.settle();
  return { adds: after.filter((n) => !before.includes(n)), undo, "after Reset": names().length };
}

/** Scene view of a game that has no scene files: the game itself, standing still at its start. */
async function itself(game: Game, app: App): Promise<object> {
  await app.go(`play/scene?${DEVICE}`);
  if (!(await app.joined("scene"))) return { joined: false };
  const still = await until(() => game.status("scene")?.paused, 45_000);
  await game.settle();
  return { "stands still": Boolean(still), things: things(game.daichi.session("scene")) };
}

/** Picks a thing in the running game and types an X there: what that writes, and Reset. */
async function picked(game: Game, app: App): Promise<object> {
  const { scenario, thing, x } = game.test.edit.playing;
  const project = game.daichi.project.id;
  const since = Date.now();
  await app.go(`play/game?scenario=${scenario}&${DEVICE}`);
  if (!(await app.joined("game"))) return { joined: false };
  await game.opened("game", scenario, since);
  await game.daichi.send("game", { type: "pause" });
  await until(() => game.status()?.paused, 5000);
  await game.settle();
  const node = nodesOf(game.daichi.session("game")).find((n) => n.name.includes(thing));
  if (!node) return { [thing]: "isn't there" };
  // Nobody knows the line that made it: it can only be read.
  if ("code" in node.source && !node.source.code)
    return {
      selects: await app.click(thing, "game"),
      "the Inspector shows": await app.inspector(),
    };
  const { source } = node;
  const text =
    "code" in source ? readFileSync(game.file(source.code.split(/[:#]/)[0] ?? ""), "utf8") : "";
  const get = async () =>
    "file" in source
      ? (await game.daichi.rpc("content.get", { project, file: source.file })).value
      : readFileSync(game.file(source.code.split(/[:#]/)[0] ?? ""), "utf8");
  const first = await get();
  const written = async () =>
    "file" in source
      ? changed(first, await get())
      : (source.code.includes("#") ? moved : lines)(text, String(await get()));
  const selects = await app.click(thing, "game");
  const out: Record<string, unknown> = { selects, "the Inspector shows": await app.inspector() };
  const [row, label] = node.id.startsWith("ui:") ? ["Pos X", "Pos X"] : ["Position", "X"];
  if (await app.type(row, label, String(x))) {
    out[`X set to ${x}`] = await written();
    await game.daichi.rpc("edits.reset", { project });
    await sleep(900);
    out["after Reset"] = await written();
  }
  return out;
}

/** Objects the game's own code made: what the Inspector shows, a value typed in, a drag, and undo. */
async function code(
  game: Game,
  app: App,
  made: NonNullable<Game["test"]["edit"]["codeMade"]>,
): Promise<object> {
  const project = game.daichi.project.id;
  await app.go(`play/scene/scenario:${made.scenario}?${DEVICE}`);
  if (!(await app.joined("scene"))) return { joined: false };
  await until(() => game.status("scene")?.paused, 15_000);
  await game.settle();
  const file = game.file(made.file);
  const text = readFileSync(file, "utf8");
  const written = () => lines(text, readFileSync(file, "utf8"));
  const where = (name: string) => {
    const s = game.daichi.session("scene");
    const node = nodesOf(s).find((n) => n.name.includes(name) && rectOf(s, n.id));
    return node ? box(rectOf(s, node.id)) : null;
  };
  /** Until the picture is as before: a page that isn't on Vite loads again for a Reset. */
  const back = async (name: string, at: string | null) => {
    await game.daichi.rpc("edits.reset", { project });
    await sleep(900);
    await until(() => where(name) === at, 5_000);
  };
  const out: Record<string, unknown> = {};
  for (const name of made.things) {
    const at = where(name);
    const selected = await app.click(name);
    const shows = await app.inspector();
    const over = await app.over("scene");
    const typed: Record<string, unknown> = {};
    if (await app.type("Position", "X", String(made.x))) {
      typed[`X set to ${made.x}`] = { code: written(), outline: [at, where(name)] };
      await game.daichi.rpc("content.undo", { project });
      await sleep(900);
      typed["after undo"] = { code: written(), outline: where(name) };
      await back(name, at);
    }
    await app.drag(name, [40, 24]);
    const dragged = { code: written(), outline: [at, where(name)] };
    await back(name, at);
    out[name] = {
      selected,
      shows,
      ...(over && { "over the picture": over }),
      ...typed,
      dragged,
      "after Reset": { code: written(), outline: where(name) },
    };
  }
  return out;
}
