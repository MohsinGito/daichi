import { existsSync } from "node:fs";
import { defineConfig, type PluginOption } from "vite";

// In dev, Mosim's link (Scenarios, Actions, live tuning) joins when Mosim's folder is here and
// Mosim didn't already start the server with its own link config. Builds never include it.
const LINK = new URL("./.mosim/local/link/runtime/vite.js", import.meta.url);

export default defineConfig(async ({ command }) => {
  const plugins: PluginOption[] = [];
  const viaLinkConfig = process.argv.some((a) => a.includes("link/vite.config"));
  if (command === "serve" && !viaLinkConfig && existsSync(LINK)) {
    const { mosimLink } = await import(LINK.href);
    plugins.push(mosimLink({ root: process.cwd() }));
  }
  return {
    plugins,
    server: { watch: { ignored: ["**/.mosim/**"] } },
    build: { chunkSizeWarningLimit: 4000 },
  };
});
