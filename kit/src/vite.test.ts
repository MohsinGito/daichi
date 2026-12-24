import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer, type Plugin, resolveConfig, type ViteDevServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { daichiLink } from "./vite";

const SCREEN = "src/content/screens/hud.screen.json";
const PAGE = `<html><head><title>Game</title></head><body>
<script type="module" src="/src/main.ts"></script></body></html>`;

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
async function serve({ linked = true, page = "", files = {} }: Setup = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "daichi-link-")));
  clean.push(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const copy = join(dir, ".daichi/local/kit");
  if (linked) write(".daichi/local/kit/engine/link/index.ts", "");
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

/** What the page is told when a file of the game changes, and whether Vite may go on to reload it. */
async function changed(
  { dir, server }: { dir: string; server: ViteDevServer },
  file: string,
  text: string,
) {
  const sent: unknown[] = [];
  server.ws.send = ((message: unknown) => sent.push(message)) as never;
  const plugin = server.config.plugins.find((p) => p.name === "daichi-link") as Plugin;
  const update = plugin.handleHotUpdate as (ctx: object) => Promise<unknown[] | undefined>;
  const ctx = { file: join(dir, file), server, modules: [], read: () => text, timestamp: 0 };
  const left = await update.call(plugin, ctx);
  return { sent, reloads: left === undefined };
}

describe("daichiLink", () => {
  it("puts its script before everything else of the page", async () => {
    const { server } = await serve();
    const html = await server.transformIndexHtml("/", PAGE);
    const ours = html.indexOf('src="/@daichi-link"');
    expect(ours).toBeGreaterThan(0);
    expect(ours).toBeLessThan(html.indexOf("<title>"));
    expect(ours).toBeLessThan(html.indexOf("/src/main.ts"));
  });

  it("loads the engine's link, and what that imports, from Daichi's copy", async () => {
    const { copy, server } = await serve();
    const id = async (name: string) => (await server.pluginContainer.resolveId(name))?.id;
    expect(await id("/@daichi-link")).toBe(join(copy, "engine/link/index.ts"));
    expect(await id("@daichi/kit/link")).toBe(join(copy, "kit/link.ts"));
    expect(await id("@daichi/runtime/content/json")).toBe(join(copy, "runtime/content/json.ts"));
  });

  it("says where the page is in the game", async () => {
    const game = await serve({ page: "client" });
    const html = await game.server.transformIndexHtml("/", PAGE);
    expect(html).toContain('data-daichi-folder="client/"');
    const { sent } = await changed(game, `client/${SCREEN}`, "{}");
    expect(sent).toMatchObject([{ data: { files: { [`/${SCREEN}`]: {} } } }]);
  });

  it("leaves the page alone when Daichi doesn't know the engine", async () => {
    const { server } = await serve({ linked: false });
    expect(await server.transformIndexHtml("/", PAGE)).not.toContain("@daichi-link");
  });

  it("isn't there when the game is built", async () => {
    const { dir, plugin } = await serve();
    const inline = { root: dir, configFile: false as const, plugins: [plugin()] };
    const names = async (command: "build" | "serve") =>
      (await resolveConfig(inline, command)).plugins.map((p) => p.name);
    expect(await names("serve")).toContain("daichi-link");
    expect(await names("build")).not.toContain("daichi-link");
  });

  it("sends a changed content file to the page, which stays as it is", async () => {
    const game = await serve();
    const { sent, reloads } = await changed(game, SCREEN, '{ "root": {} }');
    expect(sent).toEqual([
      { type: "custom", event: "daichi:reload", data: { files: { [`/${SCREEN}`]: { root: {} } } } },
    ]);
    expect(reloads).toBe(false);
    expect(await changed(game, SCREEN, '{ "root": ')).toEqual({ sent: [], reloads: false });
  });

  it("leaves the page alone for a hand edit the game already shows, and only for that", async () => {
    const text = "this.add.image(200, 40, 'hero');\n";
    const sha = createHash("sha256").update(text).digest("hex");
    const game = await serve({
      files: { ".daichi/local/live-writes.json": JSON.stringify({ "src/game.ts": sha }) },
    });
    expect(await changed(game, "src/game.ts", text)).toEqual({ sent: [], reloads: false });
    expect((await changed(game, "src/game.ts", `${text}// more`)).reloads).toBe(true);
    expect((await changed(game, "src/other.ts", text)).reloads).toBe(true);
  });
});

describe("content files the page takes in place", () => {
  it.each([
    "src/content/scenes/arena.scene.json",
    "src/content/kit/colors.json",
    "src/content/kit/slices/ui/panel.slice.json",
    "src/economy/sources.json",
    "client/src/audio/events.json",
  ])("%s", async (path) => {
    const { sent, reloads } = await changed(await serve(), path, "{}");
    expect(sent).toHaveLength(1);
    expect(reloads).toBe(false);
  });

  it("sends a CSV as its text", async () => {
    const { sent } = await changed(await serve(), "src/economy/curves/xp.csv", "level,xp");
    expect(sent).toMatchObject([{ data: { files: { "/src/economy/curves/xp.csv": "level,xp" } } }]);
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
    expect((await changed(await serve(), path, "{}")).sent).toEqual([]);
  });
});
