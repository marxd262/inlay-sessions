import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ShellDb } from "./db";
import { runLegacyImports } from "./legacy";
import { emptyPractice } from "./practice";
import { mem } from "./testing/mem-storage";
import { type TestState, testTool } from "./testing/test-tool";
import type { Whole } from "./types";
import { defaultWhole, loadWhole, serializeWhole, STORAGE_KEY } from "./whole";

const NOW = 1_764_600_000_000;
const oldLs = () => mem({ "old-test": JSON.stringify({ n: 7, rows: [1, 2, 3] }) });
const ok = vi.fn(async () => true);

describe("legacy imports", () => {
  it("takes over the old data once, marks it and saves everything", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    const replace = vi.fn(async () => true);
    const r = await runLegacyImports({ ls: oldLs(), now: NOW }, tools, w, replace);
    expect(r).toEqual({ imported: ["old-test"], failed: [] });
    expect(w.tools.test).toEqual({ n: 7, rows: [1, 2, 3] });
    expect(w.shared.migrated["old-test"]).toBe(NOW);
    expect(replace).toHaveBeenCalledWith(w);
  });

  it("the marker prevents a second run", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    w.shared.migrated["old-test"] = 1;
    const r = await runLegacyImports({ ls: oldLs(), now: NOW }, tools, w, ok);
    expect(r).toEqual({ imported: [], failed: [] });
    expect(w.tools.test).toEqual({ n: 0, rows: [] });
  });

  it("never overwrites a tool that already has its own data, but marks it", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    w.tools.test = { n: 1, rows: [] };
    const r = await runLegacyImports({ ls: oldLs(), now: NOW }, tools, w, ok);
    expect(r.imported).toEqual([]);
    expect(w.tools.test).toEqual({ n: 1, rows: [] });
    expect(w.shared.migrated["old-test"]).toBe(NOW);
  });

  it("nothing there: marks it and imports nothing", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    const r = await runLegacyImports({ ls: mem(), now: NOW }, tools, w, ok);
    expect(r).toEqual({ imported: [], failed: [] });
    expect(w.shared.migrated["old-test"]).toBe(NOW);
  });

  it("unreadable old data is reported as failed, never half taken over", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    const r = await runLegacyImports({ ls: mem({ "old-test": "{nope" }), now: NOW }, tools, w, ok);
    expect(r.failed).toEqual(["old-test"]);
    expect(w.tools.test).toEqual({ n: 0, rows: [] });
  });

  it("save failure leaves no marker, so the next start tries again", async () => {
    const tools = [testTool()];
    const w = defaultWhole(tools);
    const r = await runLegacyImports({ ls: oldLs(), now: NOW }, tools, w, async () => false);
    expect(r.failed).toEqual(["old-test"]);
    expect(w.shared.migrated["old-test"]).toBeUndefined();
  });

  it("import twice gives the same row counts (two tabs on the very first start)", async () => {
    const f = new IDBFactory();
    const run = async () => {
      const tools = [testTool()];
      const db = await ShellDb.open(f, tools);
      const w = (await db.load()) ?? defaultWhole(tools);
      return { db, tools, w };
    };
    const a = await run();
    const b = await run(); // both loaded before either imported: neither sees a marker
    // at the same time, as two restored tabs would
    await Promise.all([a, b].map((t) => runLegacyImports({ ls: oldLs(), now: NOW }, t.tools, t.w, async (w) => (await t.db.replaceAll(w), true))));
    expect((await a.db.stats()).stores["test.rows"]).toBe(3);
    expect(((await a.db.load())!.tools.test as TestState).rows).toEqual([1, 2, 3]);
  });

  it("with the localStorage fallback the takeover lands in inlay-sessions.v1", async () => {
    const tools = [testTool()];
    const ls = oldLs();
    const w = defaultWhole(tools);
    await runLegacyImports({ ls, now: NOW }, tools, w, async (next: Whole) => (ls.setItem(STORAGE_KEY, serializeWhole(next, tools)), true));
    const back = loadWhole(ls, tools, NOW);
    expect(back.tools.test).toEqual({ n: 7, rows: [1, 2, 3] });
    expect(back.shared.migrated["old-test"]).toBe(NOW);
  });

  it("a clock left running in the old app comes over with its lastSeen", async () => {
    const tool = testTool();
    const since = NOW - 3 * 3_600_000;
    tool.legacy![0].read = async () => ({ state: { n: 1, rows: [] }, shared: { practice: { ...emptyPractice(), stopwatch: { acc: 0, since }, lastSeen: since + 60_000 } } });
    const w = defaultWhole([tool]);
    await runLegacyImports({ ls: mem(), now: NOW }, [tool], w, ok);
    expect(w.shared.practice.stopwatch.since).toBe(since);
    expect(w.shared.practice.lastSeen).toBe(since + 60_000);
  });
});
