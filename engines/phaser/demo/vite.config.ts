import { defineConfig } from "vite";

export default defineConfig({
  server: { watch: { ignored: ["**/.daichi/**"] } },
  build: { chunkSizeWarningLimit: 4000 },
});
