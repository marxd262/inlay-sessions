import { defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

// One build per target (scripts/build.mjs): the single-file plugin cannot inline two entries in one run.
const TOOLS = ["notes", "vibrato", "bends", "metronome", "timing"];
const target = TOOLS.includes(process.env.TARGET ?? "") ? process.env.TARGET! : "toolkit";

export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  // service worker, manifest and icons belong to the toolkit only
  publicDir: target === "toolkit" ? "public" : false,
  build: {
    emptyOutDir: target === "toolkit",
    rollupOptions: { input: `${target === "toolkit" ? "index" : target}.html` },
  },
  // dates are local: tests about summer time need a zone that has it, on every machine (CI runs in UTC)
  test: { env: { TZ: "Europe/Berlin" } },
});
