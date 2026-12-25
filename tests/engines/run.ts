/**
 * Plays real games through a real Daichi and writes down everything it answers, so a change to
 * Daichi can be compared with what it did before (docs/DEVELOPING.md, "Test the engines").
 *
 *   npm run test:engines                       every game, compared with its answers in the repo
 *   npm run test:engines -- phaser three/demo  only these
 *   … --write                                  keeps the new answers in the repo
 *   … --pictures <folder>                      compares the pictures with the ones there
 *
 * New answers and pictures go to `target/test-engines/<game>/`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { App } from "./app.ts";
import { broken, stopped, unlinked } from "./broken.ts";
import { Chrome } from "./chrome.ts";
import { Server } from "./daichi.ts";
import { edits } from "./edit.ts";
import { Game, type GameTest, PHONE } from "./game.ts";
import { parts } from "./parts.ts";
import { differ, pictures } from "./pictures.ts";
import * as play from "./play.ts";
import { teach } from "./teach.ts";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(REPO, "target/test-engines");

const { values: flags, positionals: wanted } = parseArgs({
  allowPositionals: true,
  options: { write: { type: "boolean" }, pictures: { type: "string" } },
});

/** Every `engines/<id>/test/<name>.game.ts`, as `<id>/<name>`, and here `own/<name>.game.ts`. */
const games = [
  ...readdirSync(join(REPO, "engines")).map((id) => ({
    id,
    dir: join(REPO, "engines", id, "test"),
  })),
  { id: "own", dir: join(REPO, "tests/engines/own") },
]
  .filter(({ dir }) => existsSync(dir))
  .flatMap(({ id, dir }) =>
    readdirSync(dir)
      .filter((f) => f.endsWith(".game.ts"))
      .map((f) => ({ id, name: `${id}/${basename(f, ".game.ts")}`, file: join(dir, f) })),
  )
  .filter(({ name }) => !wanted.length || wanted.some((w) => `${name}/`.startsWith(`${w}/`)));

/** Every question, in order. Each opens the game afresh, so one that fails doesn't touch the next. */
const PLAY = {
  joins: play.joins,
  console: play.consoleLines,
  transport: play.transport,
  look: play.look,
  scenarios: play.scenarios,
  actions: play.actions,
  configs: play.configs,
  captures: play.captures,
  films: play.films,
  more: play.more,
  sounds: play.sounds,
  "another game in the same page": play.anotherGame,
};

/** Every answer, or why the game can't be played here: what its engine needs isn't on this PC. */
async function ask(
  server: Server,
  chrome: Chrome,
  id: string,
  test: GameTest,
  out: string,
): Promise<object | string> {
  const answers: Record<string, unknown> = {};
  const shots = join(out, "pictures");
  const note = async (name: string, answer: () => Promise<unknown>) => {
    const start = performance.now();
    answers[name] = await answer().catch((e: Error) => ({ failed: e.message }));
    console.log(`  ${name} (${((performance.now() - start) / 1000).toFixed(1)} s)`);
  };
  const game = await Game.start(REPO, join(out, "game"), server.host, chrome, test);
  try {
    if (!(await game.serve())) {
      const { missing } = game.daichi.proc;
      if (missing) return missing;
      throw new Error(`its server didn't start:\n${game.daichi.proc.lines.join("\n")}`);
    }
    await note("files", () => play.files(game, server));
    // The first page makes the dev server prepare the game's packages, which reloads it.
    await game.open();
    await game.frames(120);
    for (const [name, question] of Object.entries(PLAY))
      await note(name, () => question(game, shots));
    // From here the app shows the game; two pages in one session would answer for each other.
    await game.page.leave();
    const app = await App.open(chrome, game.daichi, test.ownTime);
    await note("scene view", () => edits(game, app));
    await note("pictures", () => pictures(game, app, shots));
    await note("broken Scenarios", () => broken(game, app));
    await note("a server that can't start", () => stopped(game, app));
    await note("a page without Daichi", () => unlinked(game, app));
    if (id === "own") await note("Teach it", () => teach(game, app, shots));
    await app.page.leave();
    await note("changes", () => play.changes(game));
    if (test.parts) await note("parts", () => parts(game, app, server, shots));
    await app.page.close();
    await note("Daichi restarts", () => play.restarts(game, server));
  } finally {
    await game.stop();
  }
  return answers;
}

/** What differs between two answers, one line each. */
function differences(was: unknown, now: unknown, at: string): string[] {
  if (JSON.stringify(was) === JSON.stringify(now)) return [];
  if (!was || !now || typeof was !== "object" || typeof now !== "object")
    return [`${at}\n      was ${JSON.stringify(was)}\n      now ${JSON.stringify(now)}`];
  if (Array.isArray(was) && Array.isArray(now) && was.every((v) => typeof v === "string"))
    return [
      ...was.filter((v) => !now.includes(v)).map((v) => `${at}\n      - ${v}`),
      ...now.filter((v) => !was.includes(v)).map((v) => `${at}\n      + ${v}`),
    ];
  const [a, b] = [was as Record<string, unknown>, now as Record<string, unknown>];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
    differences(a[k], b[k], at ? `${at} › ${k}` : k),
  );
}

// Daichi and Chrome stop when the test ends (`exit`), which a signal alone doesn't say.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => process.exit(1));

mkdirSync(OUT, { recursive: true });
const server = await Server.start(REPO, OUT);
const chrome = await Chrome.start();
let changed = 0;
try {
  for (const { id, name, file } of games) {
    console.log(name);
    const { game: test } = (await import(pathToFileURL(file).href)) as { game: GameTest };
    const out = join(OUT, name.replace("/", "-"));
    rmSync(join(out, "pictures"), { recursive: true, force: true });
    const answers = await ask(server, chrome, id, test, out);
    if (typeof answers === "string") {
      console.log(`  skipped: ${answers}`);
      continue;
    }
    const text = `${JSON.stringify(answers, null, 2)}\n`;
    writeFileSync(join(out, "answers.json"), text);
    const kept = file.replace(/\.game\.ts$/, ".answers.json");
    const was = existsSync(kept) ? JSON.parse(readFileSync(kept, "utf8")) : {};
    const list = differences(was, answers, "");
    for (const line of list) console.log(`    ${line}`);
    console.log(list.length ? `  ${list.length} answers changed` : "  the same answers");
    changed += list.length;
    if (flags.write) writeFileSync(kept, text);
    if (!flags.pictures) continue;
    const page = await chrome.page(PHONE);
    const shots = join(out, "pictures");
    for (const picture of readdirSync(shots).sort()) {
      const was = join(flags.pictures, name.replace("/", "-"), picture);
      const share = existsSync(was) ? await differ(page, was, join(shots, picture)) : undefined;
      if (share !== 0)
        console.log(`    ${picture}: ${share === undefined ? "new" : `${share}% differs`}`);
    }
    await page.close();
  }
} finally {
  await chrome.stop();
  await server.stop();
}
process.exit(changed && !flags.write ? 1 : 0);
