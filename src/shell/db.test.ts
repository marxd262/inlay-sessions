import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { DB_NAME, ShellDb } from "./db";
import { ping, removeEntry, updateEntry } from "./practice";
import { testTool } from "./testing/test-tool";
import { defaultWhole } from "./whole";
import type { Tool } from "./types";

const setup = async (f = new IDBFactory(), tools: Tool[] = [testTool()]) => ({ f, tools, db: await ShellDb.open(f, tools) });

describe("ShellDb", () => {
  it("is called inlay-sessions", () => expect(DB_NAME).toBe("inlay-sessions"));

  it("an empty database loads as null", async () => {
    const { db } = await setup();
    expect(await db.load()).toBeNull();
  });

  it("round-trips shared settings, practice, markers and the tool's state with its rows", async () => {
    const { f, tools, db } = await setup();
    const w = defaultWhole(tools);
    w.shared.settings.lang = "en";
    w.shared.lastExport = 5;
    w.shared.migrated.x = 9;
    ping(w.shared.practice, 1000, "test.b");
    w.shared.practice.stopwatch = { acc: 7000, since: null };
    w.tools.test = { n: 2, rows: [10, 20] };
    expect(await db.save(w)).toBe(true);
    db.close();
    const again = await ShellDb.open(f, [testTool()]);
    const back = (await again.load())!;
    expect(back.shared.settings.lang).toBe("en");
    expect(back.shared.lastExport).toBe(5);
    expect(back.shared.migrated).toEqual({ x: 9 });
    expect(back.shared.practice.log).toMatchObject([{ start: 1000, end: 1000, tool: "test.b" }]);
    expect(back.shared.practice.stopwatch).toEqual({ acc: 7000, since: null });
    expect(back.tools.test).toEqual({ n: 2, rows: [10, 20] });
    expect((await again.stats()).stores["test.rows"]).toBe(2);
  });

  it("a second save without changes writes nothing", async () => {
    const { tools, db } = await setup();
    const w = defaultWhole(tools);
    ping(w.shared.practice, 1000, "test.b");
    await db.save(w);
    expect(await db.save(w)).toBe(false);
  });

  it("a deleted practice entry leaves the store", async () => {
    const { tools, db } = await setup();
    const w = defaultWhole(tools);
    ping(w.shared.practice, 1000, "test.b");
    await db.save(w);
    w.shared.practice.log = [];
    await db.save(w);
    expect((await db.stats()).stores.practice).toBe(0);
  });

  // moved from NoteLearner's db tests
  it("persists deleted and edited phases", async () => {
    const { tools, db } = await setup();
    const w = defaultWhole(tools);
    w.shared.practice.log.push({ start: 0, end: 1000, tool: "test.b" }, { start: 5000, end: 9000, tool: "test.other" });
    await db.save(w);
    removeEntry(w.shared.practice, w.shared.practice.log[0]);
    updateEntry(w.shared.practice, w.shared.practice.log[0], { start: 5000, end: 7000, tool: "shell" });
    await db.save(w);
    const back = (await db.load())!;
    expect(back.shared.practice.log.map((i) => [i.start, i.end, i.tool])).toEqual([[5000, 7000, "shell"]]);
    expect((await db.stats()).stores.practice).toBe(1);
  });

  it("replaceAll empties every store and writes the new state", async () => {
    const { tools, db } = await setup();
    const w = defaultWhole(tools);
    w.tools.test = { n: 1, rows: [1, 2, 3] };
    await db.save(w);
    const next = defaultWhole(tools);
    next.tools.test = { n: 5, rows: [7] };
    await db.replaceAll(next);
    expect((await db.stats()).stores["test.rows"]).toBe(1);
    expect((await db.load())!.tools.test).toEqual({ n: 5, rows: [7] });
  });

  it("an import in a file with fewer tools replaces only its own tools: the others keep their progress", async () => {
    const f = new IDBFactory();
    const a = testTool(), b = { ...testTool(), id: "other" };
    const full = await ShellDb.open(f, [a, b]);
    const w = defaultWhole([a, b]);
    (w.tools.test as { n: number }).n = 3;
    (w.tools.other as { n: number }).n = 7;
    await full.save(w);
    full.close();
    const single = await ShellDb.open(f, [a]); // e.g. bends.html: only one tool
    const imported = defaultWhole([a]);
    (imported.tools.test as { n: number }).n = 5;
    await single.replaceAll(imported);
    single.close();
    const back = (await (await ShellDb.open(f, [a, b])).load())!;
    expect((back.tools.test as { n: number }).n).toBe(5);
    expect((back.tools.other as { n: number }).n).toBe(7);
  });

  it("a replaceAll that fails while writing keeps the data that was there (import on the data page)", async () => {
    const { tools, db } = await setup();
    const w = defaultWhole(tools);
    w.tools.test = { n: 2, rows: [1, 2] };
    await db.save(w);
    const next = defaultWhole(tools);
    next.tools.test = { n: 9, rows: [5] };
    const write = tools[0].data.idb.write;
    tools[0].data.idb.write = () => { throw new Error("DataCloneError"); };
    await expect(db.replaceAll(next)).rejects.toThrow();
    tools[0].data.idb.write = write;
    expect((await db.load())!.tools.test).toEqual({ n: 2, rows: [1, 2] });
  });

  it("a tab whose database another tab upgrades says so and then fails cleanly (no uncaught error)", async () => {
    const f = new IDBFactory();
    const a = testTool();
    const old = await ShellDb.open(f, [a]);
    const superseded = vi.fn();
    old.onSuperseded = superseded;
    const next = await ShellDb.open(f, [a, { ...testTool(), id: "other" }]); // the toolkit in another tab
    expect(superseded).toHaveBeenCalled();
    expect(old.superseded).toBe(true);
    await expect(old.save(defaultWhole([a]))).rejects.toThrow(/another tab/);
    await expect(old.load()).rejects.toThrow(/another tab/);
    expect((await next.stats()).stores).toHaveProperty("other.rows");
    next.close();
  });

  it("an old tab blocking the upgrade is reported, and loading goes on once it closes", async () => {
    const f = new IDBFactory();
    (await ShellDb.open(f, [testTool()])).close();
    const old = await new Promise<IDBDatabase>((res) => { const o = f.open(DB_NAME); o.onsuccess = () => res(o.result); }); // an old build: no onversionchange
    const blocked = vi.fn();
    const opening = ShellDb.open(f, [testTool(), { ...testTool(), id: "other" }], DB_NAME, blocked);
    await new Promise((r) => setTimeout(r, 20));
    expect(blocked).toHaveBeenCalled();
    old.close();
    const db = await opening;
    expect(Object.keys((await db.stats()).stores)).toContain("other.rows");
    db.close();
  });

  it("builds opened in any order add the stores they miss (notes.html first, then the toolkit)", async () => {
    const f = new IDBFactory();
    const a = testTool(), b = { ...testTool(), id: "other" };
    (await ShellDb.open(f, [a])).close();
    const all = await ShellDb.open(f, [a, b]);
    expect(Object.keys((await all.stats()).stores)).toContain("other.rows");
    all.close();
    const small = await ShellDb.open(f, [a]); // the smaller build still opens the newer database
    expect(Object.keys((await small.stats()).stores)).toContain("test.rows");
    small.close();
  });

  it("lifts a tool's stored input setting into the shared part on load", async () => {
    const f = new IDBFactory();
    const tool = testTool();
    tool.liftShared = (raw) => ((raw as { input?: unknown })?.input ? { input: (raw as { input: never }).input } : {});
    (await ShellDb.open(f, [tool])).close();
    const open = f.open(DB_NAME);
    const raw = await new Promise<IDBDatabase>((r) => (open.onsuccess = () => r(open.result)));
    const tx = raw.transaction("state", "readwrite");
    tx.objectStore("state").put({ key: "shell.settings", value: { lang: "de", theme: "dark" } });
    tx.objectStore("state").put({ key: "test.n", value: 1 });
    tx.objectStore("state").put({ key: "test.input", value: { deviceId: "x", deviceLabel: "Helix", channel: 2, gateDb: -40 } });
    await new Promise((r) => (tx.oncomplete = r));
    raw.close();
    const w = (await (await ShellDb.open(f, [tool])).load())!;
    expect(w.shared.settings.input).toEqual({ deviceId: "x", deviceLabel: "Helix", channel: 2, gateDb: -40, detector: "pitchy" });
    expect(w.shared.settings.theme).toBe("dark");
  });
});

