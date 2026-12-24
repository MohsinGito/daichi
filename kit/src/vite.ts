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
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { classify } from "@daichi/runtime/content/content";
import type { Plugin } from "vite";
import { gameOf, isLiveWrite, modulesIn } from "./inPage";

/** What a page with the link tells the dev server (`index.ts`). */
const JOINED = "daichi:joined";

/** What a link gets for a package that isn't in this game: `import * as gui from "…"` is empty then. */
const NOT_HERE = "\0daichi:not-in-this-game:";

/** `client/` for the folder `client` in `root`; empty for `root` itself. */
function folder(root: string, inner: string): string {
  const rel = relative(root, inner).split(sep).join("/");
  return rel ? `${rel}/` : "";
}

/** `copy` is Daichi's copy in the game, `.daichi/local/kit/`: this file's folder there. */
export function daichiLink(copy = dirname(fileURLToPath(import.meta.url))): Plugin {
  /** The project's folder. */
  const root = gameOf(copy);
  /** Where links are: Daichi's copy, the game's own pack and its own side. */
  const daichi = `${join(root, ".daichi").split(sep).join("/")}/`;
  /** The page's folder: the project's own, or one in it (`client/`). */
  let viteRoot = root;
  /** The pages Daichi opened, as far as they said so (`join`). */
  const joined = new WeakSet<object>();
  /** Where the page loads a file from: the address Vite gives it when another file imports it. */
  const served = (file: string) => {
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
      return {
        optimizeDeps: {
          entries: [
            ...(optimizeDeps?.entries ? [] : pages),
            ...links.map((file) => file.split(sep).join("/")),
          ],
        },
      };
    },

    configResolved(config) {
      viteRoot = config.root;
      if (modulesIn(copy).length === 0)
        config.logger.warn(
          "[daichi] Daichi has no link for this game's engine: it plays, and Daichi can't look inside",
        );
    },

    configureServer(server) {
      // A new Scenario or action joins the page, also when `.daichi/` is above the page's folder.
      server.watcher.add(["scenarios", "actions"].map((dir) => join(root, ".daichi", dir)));
      server.ws.on(JOINED, (_, client) => joined.add(client));
    },

    async resolveId(id, importer) {
      const [, folder, path = "index"] = /^@daichi\/(kit|runtime)(?:\/(.+))?$/.exec(id) ?? [];
      if (folder) return join(copy, folder, `${path}.ts`);
      if (!/^[\w@]/.test(id) || !importer?.startsWith(daichi)) return undefined;
      // As the page itself would import it: its packages may be in a folder of the project's.
      const from = join(viteRoot, "index.html");
      return (await this.resolve(id, from, { skipSelf: true })) ?? NOT_HERE + id;
    },

    load: (id) => (id.startsWith(NOT_HERE) ? "export {}" : undefined),

    transformIndexHtml: {
      order: "pre",
      handler(_, { originalUrl = "" }) {
        const modules = modulesIn(copy);
        const asked = new URL(originalUrl, "http://page").searchParams.has("daichi");
        if (!asked || modules.length === 0) return [];
        return [
          {
            tag: "script",
            children: readFileSync(join(copy, "head.js"), "utf8"),
            injectTo: "head-prepend",
          },
          // Before the game's own module: they are there when the game makes its engine.
          ...modules.map((file) => ({
            tag: "script",
            attrs: {
              type: "module",
              src: served(file),
              // Where the page is in the project (`names.ts`).
              "data-daichi-folder": folder(root, viteRoot),
            },
            injectTo: "head-prepend" as const,
          })),
        ];
      },
    },

    async handleHotUpdate(ctx) {
      const rel = `/${relative(viteRoot, ctx.file).split(sep).join("/")}`;
      if (!rel.startsWith("/..") && classify(rel)) {
        for (const client of ctx.server.ws.clients)
          if (!joined.has(client)) client.send({ type: "full-reload" });
        return [];
      }
      if (/\.[cm]?[jt]sx?$/.test(ctx.file) && isLiveWrite(root, ctx.file, await ctx.read()))
        return [];
      return undefined;
    },
  };
}
