/**
 * `daichiLink()`: Daichi's dev link. Daichi starts the game's dev server with its own Vite config
 * (`.daichi/local/link/vite.config.mjs`: the game's config plus this plugin), so the game's code,
 * `package.json` and `vite.config` know nothing of Daichi. It
 * only runs under `vite serve`; the game's own builds never see it.
 *
 * - Adds one module script to the page, the link client (`src/link/client.ts` for Phaser,
 *   `client.three.ts` for Three.js, by the game's `package.json`): it hooks the
 *   running game for trace, picking, takes, seeding and what happened, and loads the Scenario
 *   files in `.daichi/scenarios/`. Game code never imports those, so builds never contain them.
 * - A hand edit Daichi wrote into game code is already shown by the running game: no page reload.
 * - A change to one of the game's content files is sent to the page, which applies it
 *   in place: no page reload either.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { classify } from "../core/content";

/** The URL the page loads the client from (after Vite's `base`). */
const CLIENT_URL = "@daichi-link";

export interface DaichiLinkOptions {
  /** The game root (holds `.daichi/`). Defaults to Vite's root. */
  root?: string;
}

/** The engine a game uses, from its `package.json` (Phaser when it lists both or neither). */
export function engineOf(root: string): "phaser" | "three" {
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Record<
      string,
      Record<string, unknown> | undefined
    >;
    const uses = (name: string) =>
      pkg.dependencies?.[name] !== undefined || pkg.devDependencies?.[name] !== undefined;
    return !uses("phaser") && uses("three") ? "three" : "phaser";
  } catch {
    return "phaser";
  }
}

/** The client's source: beside the bundle in Daichi's copy, or in the runtime's own sources. */
function clientFile(engine: "phaser" | "three"): string | undefined {
  const name = engine === "three" ? "client.three.ts" : "client.ts";
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    return [join(here, "src", "link", name), join(here, "..", "link", name)].find((f) =>
      existsSync(f),
    );
  } catch {
    return undefined;
  }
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

export function daichiLink(options: DaichiLinkOptions = {}): Plugin {
  let root = options.root ? resolve(options.root) : process.cwd();
  let client = clientFile(engineOf(root));
  let viteRoot = root;
  return {
    name: "daichi-link",
    apply: "serve",
    enforce: "pre",

    configResolved(config) {
      viteRoot = config.root;
      if (!options.root) root = config.root;
      client = clientFile(engineOf(root));
      if (!client)
        config.logger.warn("[daichi] the link client is missing; the game runs unlinked");
    },

    resolveId(id) {
      if (!client) return undefined;
      return id === `/${CLIENT_URL}` || id === CLIENT_URL ? client : undefined;
    },

    transformIndexHtml: {
      order: "pre",
      handler() {
        if (!client) return [];
        // First in <head>: it hooks Phaser before the game's own module creates the game.
        return [
          {
            tag: "script",
            attrs: { type: "module", src: `/${CLIENT_URL}` },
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
