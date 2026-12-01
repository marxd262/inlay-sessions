import { describe, expect, it } from "vitest";
import { storageBreakdown, storageUsage } from "./storage-stats";
import { mem } from "./testing/mem-storage";
import { testTool } from "./testing/test-tool";
import { defaultWhole } from "./whole";

const tools = [testTool()];

describe("storage stats", () => {
  it("a fresh state uses a tiny share", () => {
    expect(storageUsage(defaultWhole(tools), tools)).toBeLessThan(0.01);
  });
  // moved from NoteLearner's store tests, with this app's key
  it("usage counts all inlay-sessions keys, including backups", () => {
    const m = mem({ "inlay-sessions.v1.corrupt-1": "x".repeat(1_000_000), other: "y".repeat(1_000_000) });
    expect(storageUsage(defaultWhole(tools), tools, m)).toBeGreaterThan(0.2);
    expect(storageUsage(defaultWhole(tools), tools, m)).toBeLessThan(0.21);
  });
  it("splits the size by tool and practice time", () => {
    const w = defaultWhole(tools);
    w.tools.test = { n: 1, rows: Array.from({ length: 100 }, (_, i) => i) };
    w.shared.practice.log.push({ start: 0, end: 1000, tool: "test.b" });
    const b = storageBreakdown(w, tools);
    expect(b.byTool.test).toBeGreaterThan(200);
    expect(b.practice).toBeGreaterThan(0);
    expect(b.practice + b.byTool.test + b.rest).toBe(b.total);
  });
});
