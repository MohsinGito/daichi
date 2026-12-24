/** Scenarios that don't get there, and what the app tells the user about each. */
import { rmSync, writeFileSync } from "node:fs";
import type { App } from "./app.ts";
import type { Game } from "./game.ts";
import { until } from "./wait.ts";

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
      "Scene view says": await says(game, app, "scene", `play/scene/scenario:${id}`),
      "Play says": await says(game, app, "game", `play/game?scenario=${id}`),
    };
    rmSync(file);
    await until(() => !known(), 10_000);
  }
  return out;
}

/** What the app says beside "Couldn't open", once the game has said how it went. */
async function says(game: Game, app: App, session: string, at: string): Promise<string[] | null> {
  const since = Date.now();
  await app.go(at);
  await game.opened(session, since, LONGEST_MS);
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
