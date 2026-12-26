/**
 * How Daichi starts a game's page: the Vite installed where the page is, with the game's own
 * `vite.config` and Daichi's link beside it.
 *
 *   node <game>/.daichi/local/kit/serve.js <port>      in the folder of the page
 */
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { daichiLink } from "./vite.js";

/** The game's folder: this file is in its `.daichi/local/kit/`. */
const game = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const page = process.cwd();

/** Vite's folder, from the page's folder up, as Node finds it (a monorepo installs it above). */
function installed(): string {
  try {
    return dirname(createRequire(join(page, "package.json")).resolve("vite/package.json"));
  } catch {
    console.error(
      `Vite isn't installed for ${page}. Install the game's packages there (npm install) and start it again.`,
    );
    process.exit(1);
  }
}

const vite = (await import(
  pathToFileURL(join(installed(), "dist/node/index.js")).href
)) as typeof import("vite");
const server = await vite.createServer({
  plugins: [daichiLink()],
  server: {
    port: Number(process.argv[2]),
    // Daichi picked this port: another one would be a page it doesn't know.
    strictPort: true,
    // The link is in `.daichi/`, which may be above the page's folder.
    fs: { allow: [vite.searchForWorkspaceRoot(page), game] },
  },
});
await server.listen();
server.printUrls();
