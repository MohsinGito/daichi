import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GameTest } from "../../../tests/engines/game.ts";
import { game as plain } from "./plain.game.ts";

const made = plain.edit.codeMade;

/** The plain game with its page in `client/`, Daichi's folder beside it. */
export const game: GameTest = {
  ...plain,
  prepare(dir) {
    const client = join(dir, "client");
    mkdirSync(client, { recursive: true });
    for (const name of readdirSync(dir))
      if (name !== "client" && name !== ".daichi") renameSync(join(dir, name), join(client, name));
    const scenarios = join(dir, ".daichi/scenarios/yard.scenario.ts");
    writeFileSync(
      scenarios,
      readFileSync(scenarios, "utf8").replace("../../src/", "../../client/src/"),
    );
    const file = join(dir, ".daichi/project.json");
    const project = JSON.parse(readFileSync(file, "utf8"));
    project.run.client.vite = "client";
    project.assets.images = "client/public/assets";
    writeFileSync(file, JSON.stringify(project, null, 2));
  },
  web: "client",
  code: "client/src/yard.ts",
  edit: { ...plain.edit, ...(made && { codeMade: { ...made, file: "client/src/yard.ts" } }) },
};
