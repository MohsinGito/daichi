import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GameTest } from "../../../tests/engines/game.ts";
import { game as plain } from "./plain.game.ts";

// The loader looks for the engine in the project's own `package.json`, so there are no parts here.
const { parts: _, ...same } = plain;
const made = plain.edit.codeMade;

/** The plain game with its page in `client/`, Daichi's folder beside it, and the link added by hand. */
export const game: GameTest = {
  ...same,
  prepare(dir) {
    const client = join(dir, "client");
    mkdirSync(client, { recursive: true });
    for (const name of readdirSync(dir))
      if (name !== "client" && name !== ".daichi") renameSync(join(dir, name), join(client, name));
    writeFileSync(
      join(client, "vite.config.ts"),
      `import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(async ({ command }) => {
  if (command !== "serve") return {};
  const { daichiLink } = await import(\`\${root}.daichi/local/link/runtime/vite.js\`);
  return { plugins: [daichiLink({ root })], server: { fs: { allow: [root] } } };
});
`,
    );
    const scenarios = join(dir, ".daichi/scenarios/yard.scenario.ts");
    writeFileSync(
      scenarios,
      readFileSync(scenarios, "utf8").replace("../../src/", "../../client/src/"),
    );
    const file = join(dir, ".daichi/project.json");
    const project = JSON.parse(readFileSync(file, "utf8"));
    project.run.client.cmd = "npm --prefix client run dev -- --port $PORT --strictPort";
    writeFileSync(file, JSON.stringify(project, null, 2));
  },
  web: "client",
  code: "client/src/yard.ts",
  edit: { views: {}, ...(made && { codeMade: { ...made, file: "client/src/yard.ts" } }) },
};
