import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer, type Plugin, resolveConfig, type ViteDevServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { daichiLink, isOwnedContent } from "./link";

const SCREEN = "src/content/screens/hud.screen.json";
const PAGE = `<html><head><title>Game</title></head><body>
<script type="module" src="/src/main.ts"></script></body></html>`;

let clean: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const undo of clean.reverse()) await undo();
  clean = [];
});

/** A game on disk with its engine, and a dev server for it with Daichi's link. */
async function serve(engine: "phaser" | "three", files: Record<string, string> = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "daichi-link-")));
  clean.push(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write("package.json", JSON.stringify({ dependencies: { [engine]: "*" } }));
  write(".daichi/project.json", JSON.stringify({ name: "Game", engine }));
  write("index.html", PAGE);
  for (const [path, text] of Object.entries(files)) write(path, text);
  const server = await createServer({
    root: dir,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [daichiLink()],
  });
  clean.push(() => server.close());
  return { dir, server, write };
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
    const { server } = await serve("phaser");
    const html = await server.transformIndexHtml("/", PAGE);
    const ours = html.indexOf('src="/@daichi-link"');
    expect(ours).toBeGreaterThan(0);
    expect(ours).toBeLessThan(html.indexOf("<title>"));
    expect(ours).toBeLessThan(html.indexOf("/src/main.ts"));
  });

  it("gives each engine its own code", async () => {
    const client = async (engine: "phaser" | "three") =>
      (await (await serve(engine)).server.pluginContainer.resolveId("/@daichi-link"))?.id;
    const [phaser, three] = [await client("phaser"), await client("three")];
    expect(phaser).toBeTruthy();
    expect(three).toBeTruthy();
    expect(phaser).not.toBe(three);
  });

  it("isn't there when the game is built", async () => {
    const { dir } = await serve("phaser");
    const inline = { root: dir, configFile: false as const, plugins: [daichiLink()] };
    const names = async (command: "build" | "serve") =>
      (await resolveConfig(inline, command)).plugins.map((p) => p.name);
    expect(await names("serve")).toContain("daichi-link");
    expect(await names("build")).not.toContain("daichi-link");
  });

  it("says where the game's pictures, sounds and models are served", async () => {
    const assets = { images: "public/art", audio: "sounds" };
    const { server } = await serve("phaser", {
      ".daichi/project.json": JSON.stringify({ name: "Game", engine: "phaser", assets }),
    });
    const id = await server.pluginContainer.resolveId("virtual:daichi-link");
    const loaded = await server.pluginContainer.load(id?.id ?? "");
    const code = typeof loaded === "string" ? loaded : loaded?.code;
    const info = JSON.parse(code?.replace("export default ", "").replace(/;$/, "") ?? "");
    expect(info.assets).toEqual({ images: "/art/", audio: "/sounds/", models: "/" });
  });

  it("sends a changed content file to the page, which stays as it is", async () => {
    const game = await serve("phaser");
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
    const game = await serve("phaser", {
      ".daichi/local/live-writes.json": JSON.stringify({ "src/game.ts": sha }),
    });
    expect(await changed(game, "src/game.ts", text)).toEqual({ sent: [], reloads: false });
    expect((await changed(game, "src/game.ts", `${text}// more`)).reloads).toBe(true);
    expect((await changed(game, "src/other.ts", text)).reloads).toBe(true);
  });
});

describe("isOwnedContent", () => {
  it.each([
    SCREEN,
    "src/content/actors/coin.actor.json",
    "src/content/feel/hit.feel.json",
    "src/content/tuning/hero.tuning.json",
    "src/content/theme.json",
    "client/src/content/theme.json",
  ])("%s is the game's own content", (path) => expect(isOwnedContent(path)).toBe(true));

  it.each([
    "package.json",
    "src/levels.json",
    "../other/hud.screen.json",
    "dist/content/hud.screen.json",
    "public/hud.screen.json",
    "node_modules/some/theme.json",
    ".daichi/content/hud.screen.json",
  ])("%s isn't", (path) => expect(isOwnedContent(path)).toBe(false));
});
