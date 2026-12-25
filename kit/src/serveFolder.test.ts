import { type ChildProcess, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";

/** The program as games get it (`npm run gen:bundles`). */
const PROGRAM = join(import.meta.dirname, "../../crates/engine/bundles/serve-folder.js");
const KIT = ".daichi/local/kit";
const PAGE = "<!doctype html><html><head><title>Game</title></head><body></body></html>";

let stop: (() => unknown)[] = [];
afterEach(async () => {
  for (const undo of stop.reverse()) await undo();
  stop = [];
});

/** Free on every address: on another one of this machine's, "localhost" may be somebody else. */
const freePort = () =>
  new Promise<number>((done) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });

/** A game on disk with a pack of its own, served by `start` (what a pack's own program passes in). */
async function game(files: Record<string, string>, args: (port: number) => string[]) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "daichi-folder-")));
  stop.push(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path: string, text: string | Uint8Array) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const all = {
    ".daichi/engine/engine.json": '{ "id": "own", "skip": ["Library"] }',
    ".daichi/engine/link/index.ts": 'import { join } from "@daichi/kit";\nconst a: number = 1;\n',
    ".daichi/game/link.ts": 'import { a } from "../engine/link";\nimport "../../web/level.js";\n',
    ".daichi/local/device-link.token": "secret",
    [`${KIT}/head.js`]: "var held = true;",
    ...files,
  };
  for (const [path, text] of Object.entries(all)) write(path, text);
  copyFileSync(PROGRAM, join(dir, KIT, "serve-folder.js"));
  const port = await freePort();
  const child: ChildProcess = spawn(process.execPath, args(port), { cwd: dir, stdio: "ignore" });
  // Windows keeps the folder of a program until it has ended.
  const ended = new Promise((done) => child.once("exit", done));
  stop.push(() => child.kill() && ended);
  const at = `localhost:${port}`;
  const get = (path: string) => fetch(`http://${at}${path}`);
  await vi.waitFor(() => get("/none"), { timeout: 10_000, interval: 50 });
  return { at, write, get, text: async (path: string) => (await get(path)).text() };
}

const folder = (dir: string) => (port: number) => [`${KIT}/serve-folder.js`, dir, String(port)];

describe("serve-folder.js", () => {
  it("joins only a page Daichi opens", async () => {
    const { text } = await game({ "web/index.html": PAGE }, folder("web"));
    expect(await text("/")).toBe(PAGE);
    const html = await text("/?daichi=game");
    const order = ["var held", "importmap", "engine/link/index.ts", "game/link.ts", "<title>"];
    const at = order.map((part) => html.indexOf(part));
    expect(at[0]).toBeGreaterThan(0);
    expect(at).toEqual(at.toSorted((a, b) => a - b));
  });

  it("lets the page's plain scripts wait for the link, in their order", async () => {
    const page = `<!doctype html>
<html><head><script src="lib.js"></script><script type="importmap">{}</script></head>
<body><script>
  start();
</script><script type="module" src="main.js"></script></body></html>`;
    const { text } = await game({ "web/index.html": page }, folder("web"));
    expect(await text("/")).toBe(page);
    const html = await text("/?daichi=game");
    expect(html).toContain('<script defer src="lib.js"></script><script type="importmap">');
    expect(html).toContain('<script type="module" src="main.js">');
    const [, inline = ""] = /<script defer src="(\/index\.html\?script=\d+)">/.exec(html) ?? [];
    expect((await text(inline)).split("\n")[3]).toBe("  start();");
  });

  it("gives the page a module without its types, each at one address", async () => {
    const { text } = await game({ "web/index.html": PAGE, "web/level.js": "" }, folder("web"));
    expect(await text("/.daichi/engine/link/index.ts")).not.toContain("number");
    const side = await text("/.daichi/game/link.ts");
    expect(side).toContain('from "/.daichi/engine/link/index.ts"');
    expect(side).toContain('import "/level.js"');
  });

  it("gives the page a module that has more than types", async () => {
    const file = ".daichi/engine/link/thing.ts";
    const thing = "export class Thing {\n  constructor(private readonly id: string) {}\n}\n";
    const { text } = await game({ "web/index.html": PAGE, [file]: thing }, folder("web"));
    const module = await text(`/${file}`);
    expect(module).toContain("this.id = id");
    expect(module).toContain("sourceMappingURL=data:");
  });

  it("gives a page the link of an engine Daichi comes with", async () => {
    const link = `${KIT}/engine/link/index.ts`;
    const { text } = await game(
      { "index.html": PAGE, [link]: 'import { x } from "./x";\nconst a: number = x;\n' },
      folder("."),
    );
    const served = await text(`/${link}`);
    expect(served).toContain(`from "/${KIT}/engine/link/x"`);
    expect(served).not.toContain("number");
  });

  it("gives a module of .daichi an empty package where the page has none", async () => {
    const link = [
      'import { join } from "@daichi/kit";',
      'import * as one from "engine";',
      'import * as part from "engine/part";',
      "// taken from 'the game'",
    ].join("\n");
    const map = (imports: object) =>
      PAGE.replace("<title>", `<script type="importmap">${JSON.stringify({ imports })}</script>$&`);
    const { text, write } = await game(
      { "index.html": PAGE, ".daichi/engine/link/index.ts": link },
      folder("."),
    );
    const served = () => text("/.daichi/engine/link/index.ts");
    expect(await served()).toBe(link.replace(/"engine[^"]*"/g, '"data:text/javascript,"'));
    write("index.html", map({ engine: "/engine.js" }));
    expect(await served()).toBe(link.replace('"engine/part"', '"data:text/javascript,"'));
    write("index.html", map({ engine: "/engine.js", "engine/": "/engine/" }));
    expect(await served()).toBe(link);
  });

  it("gives a page nothing else of .daichi, and no hidden file", async () => {
    const { get } = await game({ "index.html": PAGE, ".env": "KEY=1" }, folder("."));
    for (const path of [
      "/.env",
      "/.daichi/local/device-link.token",
      "/.daichi/engine/%2e%2e/local/device-link.token",
      "/%2e%2e%2f%2e%2e%2fetc/passwd",
    ])
      expect((await get(path)).status, path).toBe(404);
  });

  it("gives a packed web build so that the browser unpacks it, and the game's own files as they are", async () => {
    const { write, get } = await game({ "index.html": PAGE }, folder("."));
    write("Build/game.js.gz", gzipSync("let on = 1;"));
    write("Build/game.data.br", brotliCompressSync("all of it"));
    write("levels.json.gz", gzipSync("[]"));
    const code = await get("/Build/game.js.gz");
    expect(code.headers.get("content-type")).toContain("text/javascript");
    expect(await code.text()).toBe("let on = 1;");
    expect(await (await get("/Build/game.data.br")).text()).toBe("all of it");
    expect((await get("/levels.json.gz")).headers.get("content-encoding")).toBe(null);
  });

  it("finds the game's content files, Scenarios and Actions", async () => {
    const { text } = await game(
      {
        "web/index.html": PAGE,
        "data/hero.tuning.json": '{ "values": { "speed": 2 } }',
        "Library/old.tuning.json": "{}",
        ".daichi/scenarios/start/boss.scenario.ts": "",
        ".daichi/actions/give.action.ts": "",
      },
      folder("web"),
    );
    const files = await text("/.daichi/local/kit/files");
    expect(files).toContain('{"/data/hero.tuning.json":{"values":{"speed":2}}}');
    expect(files).toContain('import("/.daichi/scenarios/start/boss.scenario.ts")');
    expect(files).toContain('import("/.daichi/actions/give.action.ts")');
  });

  it("builds before the page opens, again when a file changed, and says what went wrong", async () => {
    const program = `
      import { readFileSync, writeFileSync } from "node:fs";
      import { serveFolder } from "../local/kit/serve-folder.js";
      let builds = 0;
      const build = () => {
        writeFileSync("out/builds.txt", String(++builds));
        const text = readFileSync("game.txt", "utf8");
        if (text === "broken") throw new Error("line 1 is <broken>");
        writeFileSync("out/index.html", text);
      };
      serveFolder({ folder: "out", port: Number(process.argv[2]), build });`;
    const { at, write, text, get } = await game(
      { "game.txt": "one", "out/index.html": "", ".daichi/engine/serve.mjs": program },
      (port) => [".daichi/engine/serve.mjs", String(port)],
    );
    expect(await text("/")).toBe("one");
    write("game.txt", "broken");
    const failed = await get("/");
    expect([failed.status, await failed.text()]).toEqual([
      500,
      expect.stringContaining("line 1 is &lt;broken>"),
    ]);

    // An open page hears of the next change by itself.
    const page = new WebSocket(`ws://${at}/.daichi/changes?0`);
    const heard = () => new Promise((done) => page.addEventListener("message", done));
    expect(await heard()).toMatchObject({ data: "changed" });
    write("game.txt", "three");
    expect(await heard()).toMatchObject({ data: "changed" });
    expect(await text("/")).toBe("three");
    page.close();

    // A Scenario's own file isn't in the build; the engine's code beside it is.
    const builds = async () => (await text("/")) && Number(await text("/builds.txt"));
    const before = await builds();
    write(".daichi/scenarios/start/boss.scenario.ts", "");
    expect(await builds()).toBe(before);
    write(".daichi/scenarios/start/boss.gd", "");
    expect(await builds()).toBe(Number(before) + 1);
  });
});
