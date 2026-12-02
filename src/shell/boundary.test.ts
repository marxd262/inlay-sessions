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
  it("no tool imports another tool", () => {
    const toolFiles = import.meta.glob("/src/tools/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const offending = Object.entries(toolFiles).flatMap(([f, text]) => {
      const own = f.split("/")[3];
      return text.split("\n").filter((line) => {
        const m = /\b(?:import|from)\b.*["']([^"']+)["']/.exec(line);
        if (!m || !m[1].startsWith(".")) return false;
        const target = new URL(m[1], `file://${f}`).pathname.split("/");
        return target[2] === "tools" && target[3] !== own;
      }).map((line) => `${f}: ${line.trim()}`);
    });
    expect(Object.keys(toolFiles).some((f) => f.startsWith("/src/tools/vibrato/"))).toBe(true);
    expect(offending).toEqual([]);
  });
  it("no shell or shared file imports from src/tools", () => {
    const offending = Object.entries(files)
      .filter(([, text]) => text.split("\n").some(importsTool))
      .map(([f]) => f);
    expect(offending).toEqual([]);
  });
});
