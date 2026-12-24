/**
 * `daichiLink()`: the Vite plugin that joins a game to Daichi. Daichi starts the game's dev server
 * with its own Vite config (`.daichi/local/kit/vite.config.mjs`: the game's config plus this
 * plugin), so the game's code, `package.json` and `vite.config` know nothing of Daichi. It only
 * runs under `vite serve`; the game's own builds never see it.
 *
 * - Adds one module script to the page: the link of the game's engine (`engine/link/index.ts` in
 *   Daichi's copy), which hooks the running game and loads the Scenario files in
 *   `.daichi/scenarios/`. Game code never imports those, so builds never contain them.
 * - Finds `@daichi/kit/…` and `@daichi/runtime/…` in the copy: a game has no such packages.
 * - A hand edit Daichi wrote into game code is already shown by the running game: no page reload.
 * - A change to one of the game's content files is sent to the page, which applies it
 *   in place: no page reload either.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { classify } from "@daichi/runtime/content/content";
import type { Plugin } from "vite";

/** The URL the page loads the engine's link from (after Vite's `base`). */
const LINK_URL = "@daichi-link";

export interface DaichiLinkOptions {
  /** The game root (holds `.daichi/`). Defaults to Vite's root. */
  root?: string;
}

/**
 * Whether Daichi wrote this exact text as a hand edit the running game already applied
 * (`.daichi/local/live-writes.json`: root-relative path → sha256 of the text).
 */
function isLiveWrite(root: string, file: string, text: string): boolean {
  try {
    const notes = JSON.parse(
      readFileSync(join(root, ".daichi", "local", "live-writes.json"), "utf8"),
    ) as Record<string, string>;
    const rel = relative(root, file).split(sep).join("/");
    return notes[rel] === createHash("sha256").update(text).digest("hex");
  } catch {
    // No hand edit yet.
    return false;
  }
}

/** `copy` is Daichi's copy in the game (`kit/`, `runtime/`, `engine/`): this file's folder there. */
export function daichiLink(
  options: DaichiLinkOptions = {},
  copy = dirname(fileURLToPath(import.meta.url)),
): Plugin {
  let root = options.root ? resolve(options.root) : process.cwd();
  let viteRoot = root;
  const link = join(copy, "engine", "link", "index.ts");
  const linked = existsSync(link);
  return {
    name: "daichi-link",
    apply: "serve",
    enforce: "pre",

    configResolved(config) {
      viteRoot = config.root;
      if (!options.root) root = config.root;
      if (!linked)
        config.logger.warn(
          "[daichi] Daichi doesn't know this game's engine: the game runs without its link",
        );
    },

    resolveId(id) {
      if (linked && (id === `/${LINK_URL}` || id === LINK_URL)) return link;
      const [, folder, path] = /^@daichi\/(kit|runtime)\/(.+)$/.exec(id) ?? [];
      return folder && path ? join(copy, folder, `${path}.ts`) : undefined;
    },

    transformIndexHtml: {
      order: "pre",
      handler() {
        if (!linked) return [];
        // First in <head>: it hooks the engine before the game's own module starts the game.
        return [
          {
            tag: "script",
            attrs: { type: "module", src: `/${LINK_URL}` },
            injectTo: "head-prepend",
          },
        ];
      },
    },

    async handleHotUpdate(ctx) {
      // One of the game's content files: the running game takes it in place.
      const rel = `/${relative(viteRoot, ctx.file).split(sep).join("/")}`;
      if (!rel.startsWith("/..") && classify(rel)) {
        try {
          const text = await ctx.read();
          const files = { [rel]: rel.endsWith(".csv") ? text : (JSON.parse(text) as unknown) };
          ctx.server.ws.send({ type: "custom", event: "daichi:reload", data: { files } });
        } catch {
          // Mid-write or not JSON yet: the next save sends it.
        }
        return [];
      }
      if (/\.[cm]?[jt]sx?$/.test(ctx.file) && isLiveWrite(root, ctx.file, await ctx.read()))
        return [];
      return undefined;
    },
  };
}
