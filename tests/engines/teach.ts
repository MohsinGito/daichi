/**
 * An engine Daichi doesn't know, taught by pressing "Teach it" and nothing else, and Settings with
 * another engine and back. The agent is a fake one: it puts the pack there that was taken away.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { App } from "./app.ts";
import type { Game } from "./game.ts";
import { sleep, until } from "./wait.ts";

/** What an agent makes for a game whose engine Daichi doesn't have. */
const MADE = ["game", "actions", "scenarios", "engine"];

/** Hooks as the real CLI calls them; it works until `end` is there, and then sits open. */
const agent = (kept: string) => `#!/bin/sh
[ "$1" = --version ] && { echo "0.0.0 (fake)"; exit 0; }
hook() { printf '%s\\n' "$1" >> "$DAICHI_HOOKS"; }
hook '{"kind":"start","payload":{"session_id":"fake"}}'
until [ -e "${kept}/go" ]; do sleep 0.1; done
${MADE.map((part) => `cp -r "${kept}/${part}" .daichi/`).join("\n")}
until [ -e "${kept}/end" ]; do sleep 0.1; done
printf done > "$(dirname "$DAICHI_HOOKS")/ending"
hook '{"kind":"stop","payload":{"last_assistant_message":"It works."}}'
while IFS= read -r line; do :; done
`;

export async function teach(game: Game, app: App, shots: string): Promise<object> {
  const { daichi } = game;
  const kept = `${game.dir}-taught`;
  rmSync(kept, { recursive: true, force: true });
  mkdirSync(kept);
  for (const part of MADE) {
    cpSync(game.file(`.daichi/${part}`), join(kept, part), { recursive: true });
    rmSync(game.file(`.daichi/${part}`), { recursive: true });
  }
  const cli = join(kept, "agent.sh");
  writeFileSync(cli, agent(kept));
  chmodSync(cli, 0o755);
  const settings = await daichi.rpc("settings.get", {});
  await daichi.rpc("settings.set", {
    settings: { ...settings, harnessPaths: { "claude-code": cli } },
  });

  const says = async (words: string) => {
    await until(async () => (await app.over("game"))?.includes(words), 20_000);
    await sleep(500);
    return app.over("game");
  };
  /** The words of Settings' card about the engine. */
  const card = async () => {
    await sleep(800);
    return app.page.eval<string[]>(`[...document.querySelectorAll("section")]
      .findLast((s) => s.querySelector("h2")?.textContent === "Engine")
      .innerText.split("\\n").map((line) => line.trim()).filter(Boolean)`);
  };
  const picture = async (name: string) =>
    writeFileSync(join(shots, `teach-${name}.png`), await app.page.png());

  const out: Record<string, unknown> = {};
  await app.go("settings/project");
  await until(async () => (await card()).length, 10_000);
  out["Settings before"] = await card();
  await app.go("play/game");
  out["Play before"] = { says: await says("doesn't know"), tabs: await app.tabs() };
  await app.press("Teach it");
  await picture("asks");
  await app.press("Teach it");
  out["while it works"] = await says("is teaching");
  writeFileSync(join(kept, "go"), "");
  out["the first moment"] = { says: await says("first moment"), tabs: await app.tabs() };
  await picture("first-moment");
  const since = Date.now();
  await app.press("Play it");
  out["Play it brings its Scenario"] = (await game.opened("game", game.test.still, since))?.ok;
  writeFileSync(join(kept, "end"), "");
  await app.go("play/game");
  out["when it is done"] = await says("knows");
  await app.press("See what works");
  out["Settings after"] = await card();

  await app.press("Change");
  await app.press("Another engine…\nyour agent can teach it");
  await app.fill("The engine's name", "mystery");
  await app.press("Use it");
  out["another engine"] = await card();
  await app.press("Go back to Paper");
  out["and back"] = await card();
  await picture("settings");
  out["its folder is there"] = existsSync(game.file(".daichi/engine/engine.json"));
  // Another engine stops the game that runs.
  out["it starts again"] = await game.serve();
  await daichi.rpc("settings.set", { settings });
  rmSync(kept, { recursive: true, force: true });
  return out;
}
