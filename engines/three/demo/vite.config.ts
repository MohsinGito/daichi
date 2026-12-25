import { defineConfig } from "vite";

// `base` is relative so the build runs from any folder; Three.js alone is over Vite's 500 kB note.
export default defineConfig({
  base: "./",
  build: { chunkSizeWarningLimit: 1000 },
});
