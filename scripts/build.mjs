// Builds dist/index.html (toolkit) and dist/notes.html (Inlay Notes alone), each one self-contained file.
import { readFileSync } from "node:fs";
import { build } from "vite";

const TARGETS = [["toolkit", "index.html"], ["notes", "notes.html"]];

for (const [target] of TARGETS) {
  process.env.TARGET = target;
  await build({ logLevel: "warn" });
}

// a file:// page cannot load sibling scripts or styles, so everything must be inlined
for (const [, file] of TARGETS) {
  const html = readFileSync(`dist/${file}`, "utf8");
  if (/<script[^>]*\ssrc=/i.test(html) || /<link[^>]*rel="stylesheet"[^>]*href=/i.test(html)) {
    console.error(`dist/${file} references external scripts or styles`);
    process.exit(1);
  }
}
console.log(`built ${TARGETS.map(([, f]) => `dist/${f}`).join(", ")}`);
