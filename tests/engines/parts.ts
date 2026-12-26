/**
 * The parts a game's content loader can have (prices, products, sounds, marks, characters): added by
 * the command an agent uses, filled in with the app's own buttons, and used by the running game.
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { App } from "./app.ts";
import type { Server } from "./daichi.ts";
import type { Game } from "./game.ts";
import { sleep, until } from "./wait.ts";
import { plain } from "./words.ts";

/** Where the parts are, for a page of the game. */
const LOADER = "/src/content-loader";
const SOUND = join(import.meta.dirname, "../../engines/three/demo/public/sounds/pickup.wav");

export async function parts(game: Game, app: App, server: Server, to: string): Promise<object> {
  const { add, uses } = game.test.parts ?? { add: [] };
  const out: Record<string, unknown> = {};
  out["the command says"] = plain(game, server.command(["content", "add", ...add], game.dir))
    .split("\n")
    .filter(Boolean);
  const made = async (page: string, act: () => Promise<void>) => {
    const answer = await writes(game, async () => {
      await app.go(page);
      await act();
    });
    writeFileSync(join(to, `parts-${page.split("/")[0]}.png`), await app.page.png());
    return answer;
  };
  out["Add a currency"] = await made("economy", () => app.press("Add a currency"));
  out["Create the catalog"] = await made("monetization", () => app.press("Create the catalog"));
  // Never the button that asks an agent: that starts a real one.
  out["a step added by hand"] = await made("retention/funnel", async () => {
    await app.fill("id (first-kill)", "start");
    await app.fill("In player words: Beats the first enemy", "Opens the game");
    await app.press("Add");
  });
  await app.page.leave();
  prepare(game);
  await game.open();
  const [currencies, profile] = ["economy/currencies.json", "feel/profile.json"].map(
    (name) => `/${files(game).find((f) => f.endsWith(name))}`,
  );
  out["prices and products"] = await dragged(
    game,
    { file: currencies ?? "", path: "/currencies/0/start", value: 25 },
    `(async () => {
      const { economy } = await import("${LOADER}/economy.ts");
      const { catalog } = await import("${LOADER}/catalog.ts");
      return { "to start with": economy.start(), products: catalog.allProducts().length };
    })()`,
  );
  // Only a content loader plays effects from files; an engine may have parts without one.
  if (existsSync(game.file(join(game.test.web ?? "", LOADER, "index.ts"))))
    out["how strong every moment is"] = await dragged(
      game,
      { file: profile ?? "", path: "/shake", value: 0.5 },
      `import("${LOADER}/index.ts").then((m) => m.content.store.content.feelProfile)`,
    );
  out["marks reach Daichi"] = await marks(game);
  out["a sound event"] = await game.read(`(async () => {
    const { sound } = await import("${LOADER}/sound.ts");
    ${HEARD}
    sound.play("ping");
    const started = async () => {
      for (let i = 0; i < 60 && !window.__heard; i++) await __clock.frames(5);
      return window.__heard;
    };
    const heard = await started();
    // As loud as it comes out, with its bus set to \`level\` while the clip still loads.
    const loud = async (level) => {
      const out = new OfflineAudioContext(1, 22050, 44100);
      sound.connect(out.destination);
      window.__heard = 0;
      sound.playMusic("ping");
      sound.volume("sfx", level);
      await started();
      const samples = (await out.startRendering()).getChannelData(0);
      return samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    };
    const full = await loud(1);
    return { heard, "with its bus at a half": Math.round((await loud(0.5)) / full * 100) / 100 };
  })()`);
  for (const [what, read] of Object.entries(uses ?? {})) out[what] = await game.read(read);
  out["page errors"] = game.page.errors.map((e) => plain(game, e));
  out["the game's build"] = build(game, add);
  return out;
}

/** JS: counts in `__heard` the sounds the page starts from here on. */
export const HEARD = `if (window.__heard === undefined) {
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.__heard++;
    return start.apply(this, args);
  };
}
window.__heard = 0;`;

/** The game's content files and Daichi's own, by path from its root. */
function files(game: Game, dir = ""): string[] {
  return readdirSync(join(game.dir, dir), { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (["node_modules", "dist", "local"].includes(f.name)) return [];
    if (f.isDirectory()) return files(game, path);
    return f.name.endsWith(".json") ? [path] : [];
  });
}

/** What files `act` made, and what is in them. */
async function writes(game: Game, act: () => Promise<void>): Promise<object> {
  const before = files(game);
  await act();
  const made = await until(() => {
    const now = files(game).filter((f) => !before.includes(f));
    return now.length ? now : undefined;
  }, 5000);
  await sleep(900);
  return Object.fromEntries(
    (made ?? []).map((f) => [f, JSON.parse(readFileSync(game.file(f), "utf8"))]),
  );
}

/** A level for the marks, how strong moments are, and a sound event with its clip. */
function prepare(game: Game): void {
  /** A file beside the game's page. */
  const own = (path: string) => join(game.test.web ?? "", path);
  const write = (path: string, json: object) => {
    const file = game.file(path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(json, null, 2));
  };
  write(".daichi/retention/levels.json", { levels: [{ id: "one", name: "One" }] });
  write(own("src/feel/profile.json"), { shake: 2 });
  const events =
    files(game).find((f) => f.endsWith("audio/events.json")) ?? own("src/audio/events.json");
  const was = existsSync(game.file(events))
    ? JSON.parse(readFileSync(game.file(events), "utf8"))
    : {};
  write(events, { ...was, ping: { clips: ["sounds/ping.wav"] } });
  mkdirSync(game.file(own("public/sounds")), { recursive: true });
  copyFileSync(SOUND, game.file(own("public/sounds/ping.wav")));
}

/** What the game reads (`read`), also while the user drags a number of a file, and after Reset. */
async function dragged(
  game: Game,
  number: { file: string; path: string; value: number },
  read: string,
): Promise<object> {
  const project = game.daichi.project.id;
  const first = await game.read(read);
  await game.page.eval("window.__same = true");
  await game.daichi.rpc("content.patch", {
    project,
    file: number.file,
    label: "a number",
    draft: true,
    ops: [{ op: "add", path: number.path, value: number.value }] as never,
  });
  await game.settle();
  const dragged = await game.read(read);
  const same = (await game.read("window.__same")) === true;
  await game.daichi.rpc("edits.reset", { project });
  await game.settle();
  return { first, dragged, "in the same page": same, "after Reset": await game.read(read) };
}

/** What the Retention tab knows after a player marked a step and lost, then won, a level. */
async function marks(game: Game): Promise<object> {
  await game.daichi.rpc("retention.clear", { project: game.daichi.project.id } as never);
  await game.read(`(async () => {
    const { retention } = await import("${LOADER}/retention.ts");
    retention.step("start");
    retention.level("one").start();
    retention.level("one").fail();
    retention.level("one").start();
    retention.level("one").done();
  })()`);
  const seen = await until(() => {
    const { traces } = game.daichi.part("retention");
    return traces.find((t) => t.levels.one?.dones);
  }, 10_000);
  const { steps, levels } = game.daichi.part("retention").files;
  if (!seen) return { steps, levels, player: null };
  const { starts, fails, dones } = seen.levels.one ?? {};
  const player = { steps: seen.steps, one: { starts, fails, dones }, origin: seen.origin };
  return { steps, levels, player };
}

/** The game built with every part in it, for players and as a playtest. */
function build(game: Game, added: string[]): object {
  const code = game.file(game.test.code);
  const text = readFileSync(code, "utf8");
  const uses = added.map((id) => `import "./content-loader/${id}";\n`).join("");
  writeFileSync(code, uses + text);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const built = (env: NodeJS.ProcessEnv) => {
    rmSync(join(game.web, "dist"), { recursive: true, force: true });
    execFileSync(npm, ["run", "build"], {
      cwd: game.web,
      stdio: "pipe",
      env: { ...process.env, ...env },
    });
    const scripts = readdirSync(join(game.web, "dist"), { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(join(game.web, "dist", f), "utf8"))
      .join("\n");
    const holds = (word: string) => scripts.includes(word);
    return {
      "its economy": holds("Gold"),
      "listens to an editor": holds("content:file"),
      "names .daichi": holds(".daichi/"),
      "sends what players do": holds("playtest.example"),
    };
  };
  const out = {
    "for players": built({}),
    "as a playtest": built({ VITE_PLAYTEST_URL: "https://playtest.example/plays" }),
  };
  writeFileSync(code, text);
  return out;
}
