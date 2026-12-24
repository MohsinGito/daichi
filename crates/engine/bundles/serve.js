// Generated from kit/src/serve.ts by `npm run gen:bundles`. Do not edit.
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { daichiLink } from "./vite.js";
// kit/src/serve.ts
/**
* How Daichi starts a game's page: the Vite installed where the page is, with the game's own
* `vite.config` and Daichi's link beside it.
*
*   node <game>/.daichi/local/kit/serve.js <port>      in the folder of the page
*/
/** The game's folder: this file is in its `.daichi/local/kit/`. */
var game = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
var page = process.cwd();
/** Vite's folder, from the page's folder up, as Node finds it (a monorepo installs it above). */
function installed() {
	try {
		return dirname(createRequire(join(page, "package.json")).resolve("vite/package.json"));
	} catch {
		console.error(`Vite isn't installed for ${page}. Install the game's packages there (npm install) and start it again.`);
		process.exit(1);
	}
}
var vite = await import(pathToFileURL(join(installed(), "dist/node/index.js")).href);
var server = await vite.createServer({
	plugins: [daichiLink()],
	server: {
		port: Number(process.argv[2]),
		strictPort: true,
		fs: { allow: [vite.searchForWorkspaceRoot(page), game] }
	}
});
await server.listen();
server.printUrls();
