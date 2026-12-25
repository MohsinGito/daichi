import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer, normalizePath, type Plugin, resolveConfig } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { daichiLink } from "./vite";

const SCREEN = "src/content/screens/hud.screen.json";
const PAGE = `<html><head><title>Game</title></head><body>
<script type="module" src="/src/main.ts"></script></body></html>`;

/** A file as Vite names it, on every system. */
const at = (...parts: string[]) => normalizePath(join(...parts));

/** Where a page loads the link in Daichi's copy from. */
const LINK = "/.daichi/local/kit/engine/link/index.ts";

let clean: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const undo of clean.reverse()) await undo();
  clean = [];
});

interface Setup {
  /** Whether Daichi's copy has a link for the game's engine. */
  linked?: boolean;
  /** Where the page is in the game. */
  page?: string;
  files?: Record<string, string>;
}

/** A game on disk with Daichi's copy in it, and a dev server for it with Daichi's link. */
type Game = Awaited<ReturnType<typeof serve>>;
async function serve({ linked = true, page = "", files = {} }: Setup = {}) {
  // By its whole name, as Vite has it: Windows says `RUNNER~1` for a long one.
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "daichi-link-")));
  clean.push(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const copy = join(dir, ".daichi/local/kit");
  if (linked) write(".daichi/local/kit/engine/link/index.ts", "");
  write(".daichi/local/kit/head.js", "var held = true;");
  write(join(page, "index.html"), PAGE);
  for (const [path, text] of Object.entries(files)) write(path, text);
  const plugin = () => daichiLink(copy);
  const server = await createServer({
    root: join(dir, page),
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [plugin()],
  });
  clean.push(() => server.close());
  return { dir, copy, server, plugin };
}

/** Which of the open pages load again when a file of the game changes. */
async function changed({ dir, server }: Game, file: string, text: string) {
  const reloaded: string[] = [];
  const client = (name: string) => ({ send: () => reloaded.push(name) });
  const [ours, plain] = [client("Daichi's page"), client("a plain page")];
  const plugin = server.config.plugins.find((p) => p.name === "daichi-link") as Plugin;
  // What `join` says in the page.
  const joined = new Map<string, (data: unknown, client: unknown) => void>();
  const on = (event: string, run: (data: unknown, client: unknown) => void) =>
    joined.set(event, run);
  const ws = { on, clients: new Set([ours, plain]) };
  const fake = { ws, watcher: { add: () => {} } };
  (plugin.configureServer as (server: object) => void)(fake);
  joined.get("daichi:joined")?.(undefined, ours);
  const update = plugin.handleHotUpdate as (ctx: object) => Promise<unknown[] | undefined>;
  const ctx = { file: join(dir, file), server: fake, modules: [], read: () => text, timestamp: 0 };
  const left = await update.call(plugin, ctx);
  return left === undefined ? "Vite decides" : reloaded;
}

describe("daichiLink", () => {
  const open = ({ server }: Game, url: string) => server.transformIndexHtml("/", PAGE, url);

  it("puts its scripts before everything else of a page Daichi opens", async () => {
    const html = await open(await serve(), "/?daichi=game");
    const order = ["var held = true;", `src="${LINK}"`, "<title>", "/src/main.ts"];
    const at = order.map((text) => html.indexOf(text));
    expect(at).toEqual(at.toSorted((a, b) => a - b));
    expect(at[0]).toBeGreaterThan(0);
  });

  it("leaves every other page alone", async () => {
    const html = await open(await serve(), "/?level=2");
    expect(html).not.toContain("held");
    expect(html).not.toContain(LINK);
  });

  it("has Vite prepare the link's packages with the game's, so none loads the page again", async () => {
    const { server } = await serve({ page: "client" });
    expect(server.config.optimizeDeps.entries).toEqual(["**/*.html", `..${LINK}`]);
  });

  it("takes the link from the game's own pack, and then the game's side of it", async () => {
    const files = {
      ".daichi/engine/engine.json": "{}",
      ".daichi/engine/link/index.ts": "",
      ".daichi/game/link.ts": "",
    };
    const srcs = async (setup: Setup) =>
      [...(await open(await serve(setup), "/?daichi=game")).matchAll(/src="([^"]+\.ts)"/g)].map(
        ([, src]) => src,
      );
    expect(await srcs({ files })).toEqual([
      "/.daichi/engine/link/index.ts",
      "/.daichi/game/link.ts",
      "/src/main.ts",
    ]);
    // Above the page's folder, they have the address their imports of each other get.
    const [link, game] = await srcs({ files, page: "client" });
    expect(link).toMatch(/^\/@fs\/.*\/\.daichi\/engine\/link\/index\.ts$/);
    expect(game).toMatch(/^\/@fs\/.*\/\.daichi\/game\/link\.ts$/);
  });

  it("finds what the link imports in Daichi's copy", async () => {
    const { copy, server } = await serve();
    const id = async (name: string) => (await server.pluginContainer.resolveId(name))?.id;
    expect(await id("@daichi/kit")).toBe(at(copy, "kit/index.ts"));
    expect(await id("@daichi/kit/link")).toBe(at(copy, "kit/link.ts"));
    expect(await id("@daichi/runtime/content/json")).toBe(at(copy, "runtime/content/json.ts"));
  });

  it("gives a link the page's own packages, and an empty module for one it doesn't have", async () => {
    const lib = "client/node_modules/some-lib";
    const { copy, dir, server } = await serve({
      page: "client",
      files: { [`${lib}/package.json`]: '{ "main": "index.js" }', [`${lib}/index.js`]: "" },
    });
    const from = (importer: string) => async (name: string) =>
      (await server.pluginContainer.resolveId(name, importer))?.id;
    const link = from(at(copy, "engine/link/index.ts"));
    expect(await link("some-lib")).toBe(at(dir, lib, "index.js"));
    const missing = (await link("other-lib/part")) ?? "";
    expect(await server.pluginContainer.load(missing)).toBe("export {}");
    expect(await from(at(dir, "client/src/main.ts"))("other-lib/part")).toBeUndefined();
  });

  it("says where the page is in the game", async () => {
    const html = await open(await serve({ page: "client" }), "/?daichi=game");
    expect(html).toContain('data-daichi-folder="client/"');
  });

  it("leaves the page alone when Daichi doesn't know the engine", async () => {
    const html = await open(await serve({ linked: false }), "/?daichi=game");
    expect(html).not.toContain("held");
  });

  it("isn't there when the game is built", async () => {
    const { dir, plugin } = await serve();
    const inline = { root: dir, configFile: false as const, plugins: [plugin()] };
    const names = async (command: "build" | "serve") =>
      (await resolveConfig(inline, command)).plugins.map((p) => p.name);
    expect(await names("serve")).toContain("daichi-link");
    expect(await names("build")).not.toContain("daichi-link");
  });

  it("leaves the page alone for a hand edit the game already shows, and only for that", async () => {
    const text = "this.add.image(200, 40, 'hero');\n";
    const sha = createHash("sha256").update(text).digest("hex");
    const game = await serve({
      files: { ".daichi/local/live-writes.json": JSON.stringify({ "src/game.ts": sha }) },
    });
    expect(await changed(game, "src/game.ts", text)).toEqual([]);
    expect(await changed(game, "src/game.ts", `${text}// more`)).toBe("Vite decides");
    expect(await changed(game, "src/other.ts", text)).toBe("Vite decides");
  });
});

describe("a content file that changed", () => {
  it.each([
    SCREEN,
    "src/content/scenes/arena.scene.json",
    "src/content/kit/colors.json",
    "src/content/kit/slices/ui/panel.slice.json",
    "src/economy/sources.json",
    "src/economy/curves/xp.csv",
    "client/src/audio/events.json",
  ])("%s: Daichi's page gets it from Daichi, another loads again", async (path) => {
    expect(await changed(await serve(), path, "{}")).toEqual(["a plain page"]);
  });

  it.each([
    "package.json",
    "src/levels.json",
    "../other/hud.screen.json",
    "dist/content/hud.screen.json",
    "public/hud.screen.json",
    "node_modules/some/theme.json",
    ".daichi/mockups/hud.screen.json",
  ])("not %s", async (path) => {
    expect(await changed(await serve(), path, "{}")).toBe("Vite decides");
  });
});
