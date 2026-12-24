/** What doesn't get there: Scenarios, the game's server, Daichi's link. What the app says about each. */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import type { App } from "./app.ts";
import type { Game } from "./game.ts";
import { sleep, until } from "./wait.ts";

const BROKEN = {
  "one that throws": { id: "throws", run: `throw new Error("the level is gone");` },
  "one that never ends": { id: "never-ends", run: "await new Promise(() => {});" },
};
/** Daichi gives a Scenario 40 s. */
const LONGEST_MS = 60_000;

export async function broken(game: Game, app: App): Promise<object> {
  const out: Record<string, unknown> = {};
  for (const [what, { id, run }] of Object.entries(BROKEN)) {
    const file = game.file(`.daichi/scenarios/${id}.scenario.ts`);
    writeFileSync(
      file,
      `export const name = "Broken";\nexport async function run() {\n  ${run}\n}\n`,
    );
    const known = () => game.daichi.part("scenarios").scenarios.some((s) => s.id === id);
    await until(known, 10_000);
    out[what] = {
      "Scene view says": await says(game, app, "scene", id, `play/scene/scenario:${id}`),
      "Play says": await says(game, app, "game", id, `play/game?scenario=${id}`),
    };
    rmSync(file);
    await until(() => !known(), 10_000);
  }
  return out;
}

/** A server that ends as soon as it starts, and Try again once it can run. */
export async function stopped(game: Game, app: App): Promise<object> {
  const file = game.file(".daichi/project.json");
  const text = readFileSync(file, "utf8");
  const own = JSON.parse(text);
  own.run.client = { cmd: "node missing.js", port: own.run.client.port };
  await game.daichi.rpc("proc.stop", { project: game.daichi.project.id, name: "client" });
  writeFileSync(file, JSON.stringify(own));
  await sleep(1500);
  const says = async (session: "game" | "scene", at: string) => {
    await app.go(at);
    const said = async () => (await app.over(session))?.includes("stopped");
    await until(said, 20_000);
    // Its buttons come in with it, and the app may just be trying once more.
    await sleep(500);
    await until(said, 20_000);
    return (await app.over(session))?.split("\n").filter(Boolean) ?? null;
  };
  const { still } = game.test;
  const out: Record<string, unknown> = {
    "Scene view says": await says("scene", `play/scene/scenario:${still}`),
    "Play says": await says("game", `play/game?scenario=${still}`),
  };
  writeFileSync(file, text);
  await sleep(1500);
  await app.press("Try again");
  out["Try again brings the game"] = Boolean(await until(() => app.reaches("game"), 60_000));
  return out;
}

/**
 * A page a command of the game's own serves, so Daichi's link isn't in it; and the same game with an
 * engine Daichi has no folder for. What the app says and shows then.
 */
export async function unlinked(game: Game, app: App): Promise<object> {
  if (!game.test.end) return { skipped: "its page is made by its engine's folder" };
  const file = game.file(".daichi/project.json");
  const text = readFileSync(file, "utf8");
  const own = JSON.parse(text);
  const { vite = ".", port } = own.run.client;
  own.run.client = { cmd: `npx vite ${vite} --port ${port} --strictPort`, port };
  const again = async (to: string) => {
    const project = game.daichi.project.id;
    await game.daichi.rpc("proc.stop", { project, name: "client" });
    writeFileSync(file, to);
    await sleep(1500);
    return game.serve();
  };
  /** Once the game's page is there; the app's words come in a second later. */
  const seen = async (session: "game" | "scene") => {
    await until(() => app.reaches(session), 20_000);
    await sleep(4000);
    await until(async () => !(await app.over(session))?.startsWith("Loading"), 10_000);
    return {
      says: await app.over(session),
      "the game can be clicked": await app.reaches(session),
      tabs: await app.tabs(),
    };
  };
  const out: Record<string, unknown> = { "its server answers": await again(JSON.stringify(own)) };
  await app.go(`play/game?scenario=${game.test.still}`);
  out.Play = await seen("game");
  if (!Object.keys(game.test.edit.views).length) {
    await app.go("play/scene");
    out["Scene view"] = await seen("scene");
  }
  await again(JSON.stringify({ ...own, engine: "mystery" }));
  await app.go(`play/game?scenario=${game.test.still}`);
  out["with an engine Daichi has no folder for"] = await seen("game");
  await again(text);
  return out;
}

/** What the app says beside "Couldn't open", once the game has said how it went. */
async function says(
  game: Game,
  app: App,
  session: string,
  id: string,
  at: string,
): Promise<string[] | null> {
  const since = Date.now();
  await app.go(at);
  await game.opened(session, id, since, LONGEST_MS);
  const words = await until(
    () =>
      app.page.eval<string[] | undefined>(`(() => {
        const says = [...document.querySelectorAll('[role="alert"]')]
          .map((e) => e.innerText)
          .find((text) => text.includes("Couldn't open"));
        return says?.split("\\n").map((line) => line.trim()).filter(Boolean);
      })()`),
    10_000,
  );
  return words ?? null;
}
