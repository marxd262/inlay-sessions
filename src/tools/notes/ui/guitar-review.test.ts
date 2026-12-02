// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { effectiveMs, setGuitarScale } from "../core/stats";
import { notesApp } from "../core/testutil";

const flush = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => {
  setGuitarScale({ name2pos: 1, guitar: 1 });
  vi.unstubAllGlobals();
});

describe("review fixes", () => {
  it("reduced motion keeps the auto-advance bar standing instead of hiding it", () => {
    expect(readFileSync("src/tools/notes/styles.css", "utf8")).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\[data-tool="notes"\] \.autobar\[data-running\]\s*\{\s*animation:\s*none/);
  });
});
