// Generated from kit/src/vite.ts by `npm run gen:bundles`. Do not edit.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
// runtime/src/content/content.ts
/** Folders content files are never read from. */
var NOT_CONTENT = /\/(?:node_modules|dist|public|docs|\.daichi)\//;
/** Known by their name and the folder they are in, wherever the game keeps that folder. */
var PART_FILE = /\/(?:audio\/(?:events|buses)|catalog\/monetization|economy\/(?:currencies|sources|sinks|unlocks|tuning))\.json$|\/economy\/(?:curves\/)?[^/]+\.csv$/;
/** Items with a file of their own, by the word before `.json` in its name. */
var SUFFIX = {
	screen: "layout",
	actor: "actor",
	scene: "scene",
	feel: "feel",
	tuning: "config"
};
/**
* What the file named `rel` is: by its name, or by the folder it is in, wherever the game keeps
* it. The id is the file name. Mirrors `classify` in `crates/project/src/content.rs`.
*/
function classify(rel) {
	if (NOT_CONTENT.test(rel)) return void 0;
	const name = rel.slice(rel.lastIndexOf("/") + 1);
	if (name === "theme.json") return { kind: "theme" };
	const kit = rel.lastIndexOf("/kit/");
	const part = kit < 0 ? void 0 : kitSlot(rel.slice(kit + 1));
	if (part) return part;
	if (rel.endsWith("/feel/profile.json")) return { kind: "feel-profile" };
	if (PART_FILE.test(rel)) return { kind: "part" };
	const item = /^(.+)\.(screen|actor|scene|feel|tuning)\.json$/.exec(name);
	return item?.[1] ? {
		kind: SUFFIX[item[2]],
		id: item[1]
	} : void 0;
}
/** A file of a kit folder (`kit/colors.json`, `kit/slices/buttons/primary.slice.json`). */
function kitSlot(rel) {
	const part = /^kit\/(colors|texts|fonts|sizes)\.json$/.exec(rel)?.[1];
	if (part) return { kind: `kit-${part}` };
	const slice = /^kit\/slices\/(?:.+\/)?([^/]+)\.slice\.json$/.exec(rel)?.[1];
	return slice ? {
		kind: "slice",
		id: slice
	} : void 0;
}
// kit/src/inPage.ts
/**
* What a page that Daichi opens has before the game's own code, whoever serves it: `head.js`, the
* link of the game's engine, and this game's side of it.
*/
/** Daichi's copy in a game is its `.daichi/local/kit/`: the game's folder, from there. */
var gameOf = (copy) => resolve(copy, "../../..");
/** The folder with what Daichi knows of the engine: the game's own pack, else the one in the copy. */
function packIn(copy) {
	const own = join(gameOf(copy), ".daichi", "engine");
	return existsSync(join(own, "engine.json")) ? own : join(copy, "engine");
}
/** The modules the page loads, in order; none when the engine has no link. */
function modulesIn(copy) {
	const link = join(packIn(copy), "link", "index.ts");
	const game = join(gameOf(copy), ".daichi", "game", "link.ts");
	return existsSync(link) ? [link, game].filter(existsSync) : [];
}
/**
* Whether Daichi wrote this exact text as a hand edit the running game already applied
* (`.daichi/local/live-writes.json`: root-relative path → sha256 of the text). `text` is what is in
* the file, unless somebody has read it already.
*/
function isLiveWrite(root, file, text) {
	try {
		const notes = JSON.parse(readFileSync(join(root, ".daichi", "local", "live-writes.json"), "utf8"));
		const rel = relative(root, file).split(sep).join("/");
		const now = text ?? readFileSync(file, "utf8");
		return notes[rel] === createHash("sha256").update(now).digest("hex");
	} catch {
		return false;
	}
}
// kit/src/vite.ts
/**
* `daichiLink()`: the Vite plugin that joins a game to Daichi. Daichi starts the game's dev server
* with it (`serve.ts`), so the game's code, `package.json` and `vite.config` know nothing of
* Daichi. It only runs under `vite serve`; the game's own builds never see it.
*
* - A page Daichi opens (`?daichi=…`) gets a few scripts before everything else: `head.js`, which
*   holds the page's time, sound and console; the link of the game's engine, which joins the
*   running game and loads the Scenario files in `.daichi/scenarios/`; and this game's side of it
*   (`inPage.ts`). Any other page gets nothing.
* - Finds `@daichi/kit` and `@daichi/runtime/…` in the copy: a game has no such packages. Another
*   package that a link imports is the game's own; one the game doesn't have is an empty module.
* - A hand edit Daichi wrote into game code is already shown by the running game: no page reload.
* - Neither for one of the game's content files: Daichi sends it to its pages itself. Only a page
*   Daichi didn't open loads again.
*/
/** What a page with the link tells the dev server (`index.ts`). */
var JOINED = "daichi:joined";
/** What a link gets for a package that isn't in this game: `import * as gui from "…"` is empty then. */
var NOT_HERE = "\0daichi:not-in-this-game:";
/** `client/` for the folder `client` in `root`; empty for `root` itself. */
function folder(root, inner) {
	const rel = relative(root, inner).split(sep).join("/");
	return rel ? `${rel}/` : "";
}
/** `copy` is Daichi's copy in the game, `.daichi/local/kit/`: this file's folder there. */
function daichiLink(copy = dirname(fileURLToPath(import.meta.url))) {
	/** The project's folder. */
	const root = gameOf(copy);
	/** Where links are: Daichi's copy, the game's own pack and its own side. */
	const daichi = `${join(root, ".daichi").split(sep).join("/")}/`;
	/** The page's folder: the project's own, or one in it (`client/`). */
	let viteRoot = root;
	/** The pages Daichi opened, as far as they said so (`join`). */
	const joined = /* @__PURE__ */ new WeakSet();
	/** Where the page loads a file from: the address Vite gives it when another file imports it. */
	const served = (file) => {
		const rel = `/${relative(viteRoot, file).split(sep).join("/")}`;
		return rel.startsWith("/..") ? `/@fs/${file.split(sep).join("/").replace(/^\//, "")}` : rel;
	};
	return {
		name: "daichi-link",
		apply: "serve",
		enforce: "pre",
		/**
		* Where Vite looks for the packages it prepares at the start: the game's pages, as without
		* Daichi, and the link. One it only meets later makes it load the page again.
		*/
		config({ root: page = ".", optimizeDeps, build = {} }) {
			const input = build.rolldownOptions?.input ?? build.rollupOptions?.input ?? "**/*.html";
			const pages = typeof input === "string" ? [input] : Object.values(input);
			const links = modulesIn(copy).map((file) => relative(resolve(page), file));
			return { optimizeDeps: { entries: [...optimizeDeps?.entries ? [] : pages, ...links.map((file) => file.split(sep).join("/"))] } };
		},
		configResolved(config) {
			viteRoot = config.root;
			if (modulesIn(copy).length === 0) config.logger.warn("[daichi] Daichi has no link for this game's engine: it plays, and Daichi can't look inside");
		},
		configureServer(server) {
			server.watcher.add(["scenarios", "actions"].map((dir) => join(root, ".daichi", dir)));
			server.ws.on(JOINED, (_, client) => joined.add(client));
		},
		async resolveId(id, importer) {
			const [, folder, path = "index"] = /^@daichi\/(kit|runtime)(?:\/(.+))?$/.exec(id) ?? [];
			if (folder) return join(copy, folder, `${path}.ts`);
			if (!/^[\w@]/.test(id) || !importer?.startsWith(daichi)) return void 0;
			const from = join(viteRoot, "index.html");
			return await this.resolve(id, from, { skipSelf: true }) ?? NOT_HERE + id;
		},
		load: (id) => id.startsWith(NOT_HERE) ? "export {}" : void 0,
		transformIndexHtml: {
			order: "pre",
			handler(_, { originalUrl = "" }) {
				const modules = modulesIn(copy);
				if (!new URL(originalUrl, "http://page").searchParams.has("daichi") || modules.length === 0) return [];
				return [{
					tag: "script",
					children: readFileSync(join(copy, "head.js"), "utf8"),
					injectTo: "head-prepend"
				}, ...modules.map((file) => ({
					tag: "script",
					attrs: {
						type: "module",
						src: served(file),
						"data-daichi-folder": folder(root, viteRoot)
					},
					injectTo: "head-prepend"
				}))];
			}
		},
		async handleHotUpdate(ctx) {
			const rel = `/${relative(viteRoot, ctx.file).split(sep).join("/")}`;
			if (!rel.startsWith("/..") && classify(rel)) {
				for (const client of ctx.server.ws.clients) if (!joined.has(client)) client.send({ type: "full-reload" });
				return [];
			}
			if (/\.[cm]?[jt]sx?$/.test(ctx.file) && isLiveWrite(root, ctx.file, await ctx.read())) return [];
		}
	};
}
export { daichiLink };
