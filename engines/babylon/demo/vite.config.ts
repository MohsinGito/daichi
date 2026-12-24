import { defineConfig } from "vite";

export default defineConfig({
  // Relative, so the build runs from any folder.
  base: "./",
  // Havok looks for its .wasm file beside its own code: Vite's copy of a package has no such file.
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  build: { chunkSizeWarningLimit: 2000 },
});
