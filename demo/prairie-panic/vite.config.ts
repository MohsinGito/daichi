import { existsSync } from "node:fs";
import { defineConfig, type PluginOption } from "vite";

// In dev, Daichi's link (Scenarios, Actions, live tuning) joins when Daichi's folder is here and
// Daichi didn't already start the server with its own link config. Builds never include it.
const LINK = new URL("./.daichi/local/link/runtime/vite.js", import.meta.url);

export default defineConfig(async ({ command }) => {
  const plugins: PluginOption[] = [];
  const viaLinkConfig = process.argv.some((a) => a.includes("link/vite.config"));
  if (command === "serve" && !viaLinkConfig && existsSync(LINK)) {
    const { daichiLink } = await import(LINK.href);
    plugins.push(daichiLink({ root: process.cwd() }));
  }
  return {
    plugins,
    server: { watch: { ignored: ["**/.daichi/**"] } },
    build: { chunkSizeWarningLimit: 4000 },
  };
});
