import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// pitchy and its fft.js are MIT licensed: every page that bundles the measuring layer carries their notice (notes.html
// too: the frame's guitar page calibrates with it)
const PAGES = ["index.html", "notes.html", "vibrato.html", "bends.html", "metronome.html"];

describe("license notices", () => {
  it.each(PAGES)("%s names pitchy and fft.js with the MIT text", (page) => {
    const html = readFileSync(page, "utf8");
    expect(html).toMatch(/pitchy \d+\.\d+\.\d+, MIT License, Copyright/);
    expect(html).toMatch(/fft\.js \d+\.\d+\.\d+, MIT License, Copyright/);
    expect(html).toContain("Permission is hereby granted, free of charge");
    expect(html).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
  });
});
