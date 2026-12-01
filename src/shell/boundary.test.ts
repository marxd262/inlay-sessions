import { describe, expect, it } from "vitest";

// the shell and shared code must work for any tool: they never import a tool's code
const all = import.meta.glob(["/src/shell/**/*.ts", "/src/shared/**/*.ts"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const files = Object.fromEntries(Object.entries(all).filter(([f]) => !f.endsWith(".test.ts")));

/** A line that imports (import … from, import "…", import("…")) a path through a tools folder. */
const importsTool = (line: string) => /\b(import|from)\b/.test(line) && /["'][^"']*\/tools\//.test(line);

describe("shell boundary", () => {
  it("covers the shell and shared code", () => {
    expect(Object.keys(files).some((f) => f.endsWith("/shell/boot.ts"))).toBe(true);
    expect(Object.keys(files).some((f) => f.endsWith("/shared/fmt.ts"))).toBe(true);
  });
  it("recognises every form of import", () => {
    expect(importsTool(`import "../tools/notes/tool";`)).toBe(true);
    expect(importsTool(`import { x } from "../tools/notes/tool";`)).toBe(true);
    expect(importsTool(`const m = () => import("../tools/notes/tool");`)).toBe(true);
    expect(importsTool(`// tools/ are registered by the entries`)).toBe(false);
  });
  it("no shell or shared file imports from src/tools", () => {
    const offending = Object.entries(files)
      .filter(([, text]) => text.split("\n").some(importsTool))
      .map(([f]) => f);
    expect(offending).toEqual([]);
  });
});
