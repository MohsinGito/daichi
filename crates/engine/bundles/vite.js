// Generated from kit/src/vite.ts by `npm run gen:bundles`. Do not edit.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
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
// kit/src/vite.ts
/**
* `daichiLink()`: the Vite plugin that joins a game to Daichi. Daichi starts the game's dev server
* with it (`serve.ts`), so the game's code, `package.json` and `vite.config` know nothing of
* Daichi. It only runs under `vite serve`; the game's own builds never see it.
*
* - A page Daichi opens (`?daichi=…`) gets two scripts before everything else: `head.js`, which
*   holds the page's time, sound and console, and the link of the game's engine
*   (`engine/link/index.ts` in Daichi's copy), which joins the running game and loads the Scenario
*   files in `.daichi/scenarios/`. Any other page gets nothing.
* - Finds `@daichi/kit` and `@daichi/runtime/…` in the copy: a game has no such packages.
* - A hand edit Daichi wrote into game code is already shown by the running game: no page reload.
* - Neither for one of the game's content files: Daichi sends it to its pages itself. Only a page
*   Daichi didn't open loads again.
*/
/** The URL the page loads the engine's link from (after Vite's `base`). */
var LINK_URL = "@daichi-link";
/** What a page with the link tells the dev server (`index.ts`). */
var JOINED = "daichi:joined";
/**
* Whether Daichi wrote this exact text as a hand edit the running game already applied
* (`.daichi/local/live-writes.json`: root-relative path → sha256 of the text).
*/
function isLiveWrite(root, file, text) {
	try {
		return JSON.parse(readFileSync(join(root, ".daichi", "local", "live-writes.json"), "utf8"))[relative(root, file).split(sep).join("/")] === createHash("sha256").update(text).digest("hex");
	} catch {
		return false;
	}
}
/** `client/` for the folder `client` in `root`; empty for `root` itself. */
function folder(root, inner) {
	const rel = relative(root, inner).split(sep).join("/");
	return rel ? `${rel}/` : "";
}
/** `copy` is Daichi's copy in the game, `.daichi/local/kit/`: this file's folder there. */
function daichiLink(copy = dirname(fileURLToPath(import.meta.url))) {
	/** The project's folder. */
	const root = resolve(copy, "../../..");
	/** The page's folder: the project's own, or one in it (`client/`). */
	let viteRoot = root;
	const link = join(copy, "engine", "link", "index.ts");
	const linked = existsSync(link);
	/** The pages Daichi opened, as far as they said so (`join`). */
	const joined = /* @__PURE__ */ new WeakSet();
	return {
		name: "daichi-link",
		apply: "serve",
		enforce: "pre",
		configResolved(config) {
			viteRoot = config.root;
			if (!linked) config.logger.warn("[daichi] Daichi has no link for this game's engine: it plays, and Daichi can't look inside");
		},
		configureServer(server) {
			server.watcher.add(["scenarios", "actions"].map((dir) => join(root, ".daichi", dir)));
			server.ws.on(JOINED, (_, client) => joined.add(client));
		},
		resolveId(id) {
			if (linked && (id === `/${LINK_URL}` || id === LINK_URL)) return link;
			const [, folder, path = "index"] = /^@daichi\/(kit|runtime)(?:\/(.+))?$/.exec(id) ?? [];
			return folder && join(copy, folder, `${path}.ts`);
		},
		transformIndexHtml: {
			order: "pre",
			handler(_, { originalUrl = "" }) {
				if (!linked || !new URL(originalUrl, "http://page").searchParams.has("daichi")) return [];
				return [{
					tag: "script",
					children: readFileSync(join(copy, "head.js"), "utf8"),
					injectTo: "head-prepend"
				}, {
					tag: "script",
					attrs: {
						type: "module",
						src: `/${LINK_URL}`,
						"data-daichi-folder": folder(root, viteRoot)
					},
					injectTo: "head-prepend"
				}];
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
