import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// One build per target (scripts/build.mjs): the single-file plugin cannot inline two entries in one run.
const target = process.env.TARGET === "notes" ? "notes" : "toolkit";

export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  // service worker, manifest and icons belong to the toolkit only
  publicDir: target === "toolkit" ? "public" : false,
  build: {
    emptyOutDir: target === "toolkit",
    rollupOptions: { input: target === "toolkit" ? "index.html" : "notes.html" },
  },
});
