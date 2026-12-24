/**
 * Builds the programs Daichi's core runs under Node, and what a game's page loads as it is, each one
 * file without imports, into `crates/engine/bundles/`. They are in git, so building the core needs
 * no Node.
 *
 *   npm run gen:bundles               after changing kit/, runtime/tools/ or what they use
 *   node scripts/bundles.mts --check   (part of `npm test`) fails when one is older than its source
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";

const BUNDLES = [
  // The layout check.
  { file: "layout-lint.js", from: "runtime/tools/lint/main.ts", format: "cjs" },
  // Render, check, measure and bake characters.
  { file: "anim.js", from: "runtime/tools/anim/main.ts", format: "cjs" },
  // The measured funnel, the fast model, the leaks.
  { file: "retention.js", from: "runtime/tools/retention/main.ts", format: "cjs" },
  // The Vite plugin that joins a game to Daichi.
  { file: "vite.js", from: "kit/src/vite.ts", format: "es" },
  // Starts the game's page with it.
  { file: "serve.js", from: "kit/src/serve.ts", format: "es" },
  // Serves the page of a game that isn't on Vite.
  { file: "serve-folder.js", from: "kit/src/serveFolder.ts", format: "es" },
  // The kit for such a page.
  { file: "kit.js", from: "kit/src/index.ts", format: "es", page: true },
  // The page's time, sound and console, held for Daichi.
  { file: "head.js", from: "kit/src/head.ts", format: "iife" },
] satisfies Bundle[];

interface Bundle {
  file: string;
  from: string;
  format: "cjs" | "es" | "iife";
  /** Loaded by a page. */
  page?: boolean;
}

const root = join(import.meta.dirname, "..");
// The comments that name each module are relative to where this runs.
process.chdir(root);

async function bundle({ from, format, page = format === "iife" }: Bundle): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    build: {
      write: false,
      minify: false,
      target: page ? "es2023" : "node22",
      // `./files`: the page's server makes that one (`serveFolder.ts`).
      rollupOptions: { external: [/^node:/, "vite", "./vite.js", "./files"] },
      // The name is what `head.ts` itself looks for.
      lib: { entry: from, formats: [format], name: "__daichiHead", fileName: () => "bundle.js" },
    },
  });
  for (const out of [result].flat())
    if ("output" in out)
      for (const chunk of out.output)
        if (chunk.type === "chunk" && chunk.isEntry)
          return `// Generated from ${from} by \`npm run gen:bundles\`. Do not edit.\n${chunk.code}`;
  throw new Error(`Vite made nothing of ${from}`);
}

const old: string[] = [];
for (const b of BUNDLES) {
  const path = join(root, "crates/engine/bundles", b.file);
  const text = await bundle(b);
  if (!process.argv.includes("--check")) writeFileSync(path, text);
  else if (readFileSync(path, "utf8") !== text) old.push(b.file);
}
if (old.length > 0) {
  console.error(
    `crates/engine/bundles: ${old.join(", ")} older than its source: npm run gen:bundles`,
  );
  process.exit(1);
}
