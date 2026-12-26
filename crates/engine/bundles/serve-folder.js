// Generated from kit/src/serveFolder.ts by `npm run gen:bundles`. Do not edit.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, realpathSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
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
// kit/src/serveFolder.ts
/**
* Serves the page of a game that isn't on Vite: a folder with an `index.html` that is there
* already, or that the engine's own build makes. `run.client` of such an engine starts it.
*
*   node .daichi/local/kit/serve-folder.js <folder> <port>
*
* An engine with a build has a program of its own in its pack, which passes that in:
*
*   import { serveFolder } from "../local/kit/serve-folder.js";
*   serveFolder({ folder: ".daichi/local/web", port: Number(process.argv[2]), build });
*
* A page Daichi opens (`?daichi=…`) gets what `daichiLink` gives one on Vite (`inPage.ts`), with
* the kit in one file, and loads again when a file of the game changed. Any other gets the folder.
*/
/** Daichi's copy in the game: this file's folder there. */
var COPY = dirname(fileURLToPath(import.meta.url));
var ROOT = gameOf(COPY);
var TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".ts": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".wasm": "application/wasm",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".ico": "image/x-icon",
	".mp3": "audio/mpeg",
	".ogg": "audio/ogg",
	".wav": "audio/wav",
	".m4a": "audio/mp4",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".ttf": "font/ttf",
	".otf": "font/otf"
};
/** The files of a web build that are packed for the browser. Others that end so are the game's to unpack. */
var PACKED = /^(.*\.(?:js|wasm|data|symbols\.json))\.(br|gz)$/i;
var { emitWarning } = process;
process.emitWarning = ((warning, ...rest) => {
	if (!String(warning).includes("stripTypeScriptTypes")) emitWarning(warning, ...rest);
});
/** What a page may load of `.daichi/`. Its other files are Daichi's, and some are secret. */
var OF_DAICHI = /^\.daichi\/(?:engine|game|scenarios|actions|local\/kit)\//;
var KIT_URL = "/.daichi/local/kit/";
/** The pack of an engine Daichi comes with, in its copy. */
var BUILT_IN_URL = `${KIT_URL}engine/`;
/** Where the kit looks for the game's files (`files.ts` finds them on Vite). */
var FILES_URL = `${KIT_URL}files`;
/**
* Says when the page is out of date, over a WebSocket: of ordinary connections a browser keeps six to
* one address, and the game may be open on more devices than that.
*/
var CHANGES_URL = "/.daichi/changes";
/** `changed`, as a WebSocket says it. */
var CHANGED = Buffer.from("\x07changed", "latin1");
var LOOK_MS = 500;
/** What of `.daichi/` the running game is made with. */
var MADE_WITH = [
	"engine",
	"game",
	"scenarios",
	"actions"
];
/** A Scenario's and an Action's own file isn't in a build; code of the engine beside one is. */
var ONLY_THE_PAGES = /^\.daichi\/(?:scenarios|actions)\/.*\.(?:ts|svg)$/;
/** Folders with nothing the game is made of: installed code, builds, what the engine fills itself. */
function notSource() {
	const facts = join(packIn(COPY), "engine.json");
	const { skip = [] } = existsSync(facts) ? JSON.parse(readFileSync(facts, "utf8")) : {};
	return /* @__PURE__ */ new Set([
		"node_modules",
		"dist",
		"build",
		...skip
	]);
}
/** Every file in `dir` with its time and size, by its path from the game's folder. */
async function filesIn(dir, skip = () => false) {
	const out = /* @__PURE__ */ new Map();
	const walk = async (at) => {
		const entries = await readdir(at, { withFileTypes: true }).catch(() => []);
		await Promise.all(entries.map(async (entry) => {
			const path = join(at, entry.name);
			if (skip(path, entry.name)) return;
			if (entry.isDirectory()) return walk(path);
			const now = await stat(path).catch(() => void 0);
			if (now) out.set(relative(ROOT, path).split(sep).join("/"), `${now.mtimeMs} ${now.size}`);
		}));
	};
	await walk(dir);
	return out;
}
function serveFolder({ folder, port, build, headers = {} }) {
	const served = resolve(ROOT, folder);
	/** The game's files as they are now. */
	const look = async () => {
		const no = notSource();
		const skip = (path, name) => name.startsWith(".") || no.has(name) || path === served && !!build;
		const parts = [filesIn(ROOT, skip)];
		for (const dir of MADE_WITH) parts.push(filesIn(join(ROOT, ".daichi", dir)));
		if (!build && served !== ROOT) parts.push(filesIn(served, skip));
		return new Map((await Promise.all(parts)).flatMap((found) => [...found]));
	};
	const differ = (a, b) => [.../* @__PURE__ */ new Set([...a.keys(), ...b.keys()])].filter((file) => a.get(file) !== b.get(file));
	/** The pages that are open, and which state of the game's files the newest has. */
	const pages = /* @__PURE__ */ new Set();
	let state = Date.now();
	/** The files the page was last made from, and why that failed. */
	let made = /* @__PURE__ */ new Map();
	let problem;
	let making;
	const upToDate = () => {
		making ??= (async () => {
			const now = await look();
			const changed = differ(made, now);
			made = now;
			if (build && changed.some((file) => !ONLY_THE_PAGES.test(file))) {
				console.log("[daichi] building the game");
				try {
					await build();
					problem = void 0;
				} catch (error) {
					problem = error instanceof Error ? error.message : String(error);
				}
				console.log(problem ? `[daichi] the build failed: ${problem}` : "[daichi] built");
			}
			if (!changed.some(needsReload)) return;
			state++;
			for (const page of pages) page.write(CHANGED);
		})().finally(() => {
			making = void 0;
		});
		return making;
	};
	/** Daichi sends its pages the content files and the user's hand edits itself. */
	const needsReload = (file) => !classify(`/${file}`) && !isLiveWrite(ROOT, join(ROOT, file));
	/** Only while a page is open, and once the files are quiet: a tool may still be writing. */
	const watch = async () => {
		let last = made;
		while (pages.size > 0) {
			const now = await look();
			if (differ(last, now).length === 0 && differ(made, now).some(needsReload)) await upToDate();
			last = now;
			await new Promise((done) => setTimeout(done, LOOK_MS));
		}
	};
	const server = createServer((req, res) => {
		answer(req, res).catch((error) => {
			console.error(error);
			if (!res.headersSent) res.writeHead(500);
			res.end(String(error));
		});
	});
	async function answer(req, res) {
		for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
		const url = new URL(req.url ?? "/", "http://page");
		const path = decodeURIComponent(url.pathname);
		const send = (type, text, status = 200) => {
			res.writeHead(status, {
				"content-type": TYPES[type],
				"cache-control": "no-store"
			});
			res.end(text);
		};
		if (path === FILES_URL) return send(".js", await filesModule());
		const inDaichi = path.startsWith("/.daichi/");
		const file = join(inDaichi ? ROOT : served, path);
		const rel = relative(inDaichi ? ROOT : served, file).split(sep).join("/");
		const hidden = rel.split("/").some((part) => part.startsWith("."));
		if (inDaichi ? !OF_DAICHI.test(rel) : hidden) return send(".txt", "not the page's", 404);
		const page = path.endsWith("/") ? join(file, "index.html") : file;
		if (page.endsWith(".html")) {
			const script = url.searchParams.get("script");
			if (script) return send(".js", scriptAt(readFileSync(page, "utf8"), Number(script)));
			await upToDate();
			const asked = url.searchParams.has("daichi");
			if (problem) return send(".html", (asked ? reload(state) : "") + sayWhy(problem), 500);
			if (existsSync(page) && asked) {
				const name = `/${relative(served, page).split(sep).join("/")}`;
				return send(".html", joined(readFileSync(page, "utf8"), name, state));
			}
		}
		const found = await stat(page).catch(() => void 0);
		if (!found?.isFile()) return send(".txt", `no ${rel || "index.html"} in ${folder}`, 404);
		const isKit = path.startsWith(KIT_URL) && !path.startsWith(BUILT_IN_URL);
		if (inDaichi && !isKit && /\.[jt]s$/.test(page)) return send(".js", forPage(page, rel, served));
		const [, name = page, packed] = PACKED.exec(page) ?? [];
		const etag = `"${found.mtimeMs}-${found.size}"`;
		const kept = {
			etag,
			"cache-control": "no-cache"
		};
		if (req.headers["if-none-match"] === etag) {
			res.writeHead(304, kept).end();
			return;
		}
		res.writeHead(200, {
			...kept,
			"content-type": TYPES[extname(name).toLowerCase()] ?? "application/octet-stream",
			"content-length": found.size,
			...packed && { "content-encoding": packed === "br" ? "br" : "gzip" }
		});
		createReadStream(page).pipe(res);
	}
	server.on("upgrade", (req, page) => {
		if (!req.url?.startsWith(CHANGES_URL)) return void page.destroy();
		const key = `${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`;
		const accept = createHash("sha1").update(key).digest("base64");
		page.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
		pages.add(page);
		page.on("close", () => pages.delete(page));
		page.on("error", () => page.destroy());
		page.on("data", () => page.end());
		if (req.url !== `${CHANGES_URL}?${state}`) page.write(CHANGED);
		if (pages.size === 1) watch();
	});
	upToDate();
	return server.listen(port, "localhost", () => console.log(`http://localhost:${port}/`));
}
/** The file an import means, also one that leaves its ending out. */
function sourceAt(path) {
	return [
		path,
		`${path}.ts`,
		`${path}.js`,
		join(path, "index.ts")
	].find((name) => extname(name) && existsSync(name)) ?? path;
}
/** `import … from "…"`, `export … from "…"`, `import("…")`: what they name beside the file, or a package. */
var IMPORT = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.\.?\/[^"']+|[\w@][^"':\s]*)\2/g;
/** A module with nothing in it. */
var EMPTY = "data:text/javascript,";
/** The packages the page itself has an address for: the names in its import map. */
function packagesOf(served) {
	return [...readFileSync(join(served, "index.html"), "utf8").matchAll(/<script[^>]*\btype=["']?importmap\b[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(([, map = "{}"]) => Object.keys(JSON.parse(map).imports ?? {}));
}
/** TypeScript as the page can run it: every line stays where it was, unless it has more than types. */
function withoutTypes(text) {
	try {
		return stripTypeScriptTypes(text);
	} catch (error) {
		const { code } = error;
		if (code !== "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX") throw error;
		return stripTypeScriptTypes(text, {
			mode: "transform",
			sourceMap: true
		});
	}
}
/**
* A module of the pack or of the game's side as the page can run it: without its types, and with
* the whole address of each file it imports. A page that asked for one file at two addresses would
* have it twice. A package the page has no address for is empty: a game that loads its engine with
* a script tag has none, and the link then takes what that script left in the page. What is wrong
* with a module, the page's console says.
*/
function forPage(path, name, served) {
	try {
		const text = readFileSync(path, "utf8");
		const plain = path.endsWith(".ts") ? withoutTypes(text) : text;
		let packages;
		const known = (name) => {
			packages ??= packagesOf(served);
			return packages.some((p) => p === name || p.endsWith("/") && name.startsWith(p));
		};
		return plain.replace(IMPORT, (found, word, quote, to) => {
			if (!to.startsWith(".")) return to.startsWith("@daichi/") || known(to) ? found : `${word}${quote}${EMPTY}${quote}`;
			const file = sourceAt(resolve(dirname(path), to));
			const from = file.startsWith(join(ROOT, ".daichi")) ? ROOT : served;
			return `${word}${quote}/${relative(from, file).split(sep).join("/")}${quote}`;
		});
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		return `throw new SyntaxError(${JSON.stringify(`${name}: ${why}`)});`;
	}
}
/** The page loads again once its files are in another state. The game's time may stand still here. */
var reload = (state) => `<script>(function hear() {
  const changes = new WebSocket(location.origin.replace("http", "ws") + "${CHANGES_URL}?${state}");
  changes.onmessage = () => location.reload();
  changes.onclose = () => (window.__daichiHead?.clock.real ?? window).setTimeout(hear, 1000);
})();<\/script>`;
/** What a player of the game sees instead of it: in the middle, clear of Daichi's buttons. */
var sayWhy = (text) => `<body style="margin:0;padding:24px;box-sizing:border-box;min-height:100vh;display:grid;align-content:safe center;background:#18181b;color:#e4e4e7"><pre style="margin:0;font:16px/1.5 system-ui,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
/**
* The page's plain scripts, waiting as modules do: at once they would run before the link, and make
* the game while nobody looks. Only a file can wait, so one that is written in the page is asked
* for as one (`scriptAt`).
*/
function inTurn(html, page) {
	return html.replace(/<script\b([^>]*)>/gi, (tag, has, at) => {
		if (!(/\btype=["']?([^"'\s]+)/i.exec(has)?.[1] ?? "text/javascript").endsWith("/javascript") || /\s(?:async|defer)\b/i.test(has)) return tag;
		return `<script defer${has}${/\ssrc=/i.test(has) ? "" : ` src="${page}?script=${at + tag.length}"`}>`;
	});
}
/** The script that is written in the page there, with its lines where they are in the page. */
function scriptAt(html, at) {
	const [code] = html.slice(at).split(/<\/script/i);
	return html.slice(0, at).replace(/[^\n]/g, "") + code;
}
/** The page with Daichi's scripts before everything else. */
function joined(text, name, state) {
	const modules = modulesIn(COPY);
	if (modules.length === 0) return text;
	const html = inTurn(text, name);
	const imports = { "@daichi/kit": `${KIT_URL}kit.js` };
	const head = [
		`<script>${readFileSync(join(COPY, "head.js"), "utf8")}<\/script>`,
		`<script type="importmap">${JSON.stringify({ imports })}<\/script>`,
		...modules.map((file) => {
			return `<script type="module" src="${`/${relative(ROOT, file).split(sep).join("/")}`}" data-daichi-folder=""><\/script>`;
		}),
		reload(state)
	].join("\n");
	const at = /<head[^>]*>/i.exec(html) ?? /<html[^>]*>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
	const cut = at ? at.index + at[0].length : 0;
	return `${html.slice(0, cut)}\n${head}\n${html.slice(cut)}`;
}
/** `files.ts` for this page: the same exports, with the paths from the game's folder. */
async function filesModule() {
	const skip = notSource();
	const content = {};
	const all = await filesIn(ROOT, (_, name) => name.startsWith(".") || skip.has(name));
	const loaders = [...all.keys()].filter((file) => /(?:^|\/)content-loader\.json$/.test(file));
	for (const file of [...all.keys()].sort()) {
		if (!file.endsWith(".json") || !classify(`/${file}`)) continue;
		try {
			content[`/${file}`] = JSON.parse(readFileSync(join(ROOT, file), "utf8"));
		} catch (error) {
			console.error(`[daichi] ${file} can't be read: ${error}`);
		}
	}
	const modules = async (dir, ending) => {
		return `{\n${[...(await filesIn(join(ROOT, ".daichi", dir))).keys()].filter((file) => file.endsWith(ending)).sort().map((file) => JSON.stringify(`/${file}`)).map((url) => `  ${url}: () => import(${url}),\n`).join("")}}`;
	};
	return `export const contentFiles = ${JSON.stringify(content)};
export const scenarioFiles = ${await modules("scenarios", ".scenario.ts")};
export const actionFiles = ${await modules("actions", ".action.ts")};
export const imported = {};
export const loaderFolders = ${JSON.stringify(loaders.map((file) => `/${dirname(file)}/`))};
export const rigFiles = {};
`;
}
var [, program, folder, port] = process.argv;
if (program && folder && port && realpathSync(program) === fileURLToPath(import.meta.url)) serveFolder({
	folder,
	port: Number(port)
});
export { serveFolder };
