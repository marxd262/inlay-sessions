import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { openPersistence, requestPersistence } from "./persist";
import { mem } from "./testing/mem-storage";
import { testTool } from "./testing/test-tool";
import { defaultWhole, serializeWhole, STORAGE_KEY } from "./whole";

const tools = [testTool()];

describe("openPersistence", () => {
  it("uses IndexedDB and starts fresh in an empty database", async () => {
    const p = await openPersistence({ idb: new IDBFactory(), ls: mem(), now: 5, tools });
    expect(p.kind).toBe("indexeddb");
    expect(p.whole).toEqual(defaultWhole(tools));
  });

  it("takes over an inlay-sessions localStorage save into an empty database", async () => {
    const w = defaultWhole(tools);
    w.tools.test = { n: 4, rows: [1] };
    const ls = mem({ [STORAGE_KEY]: serializeWhole(w, tools) });
    const p = await openPersistence({ idb: new IDBFactory(), ls, now: 5, tools });
    expect(p.kind).toBe("indexeddb");
    expect(p.whole.tools.test).toEqual({ n: 4, rows: [1] });
    expect(ls.getItem(STORAGE_KEY)).toBeNull();
  });

  it("falls back to localStorage (inlay-sessions.v1) without IndexedDB", async () => {
    const w = defaultWhole(tools);
    w.tools.test = { n: 8, rows: [] };
    const p = await openPersistence({ ls: mem({ [STORAGE_KEY]: serializeWhole(w, tools) }), now: 5, tools });
    expect(p.kind).toBe("localStorage");
    expect(p.whole.tools.test).toEqual({ n: 8, rows: [] });
  });

  it("falls back to localStorage when opening IndexedDB throws, and says why", async () => {
    const idb = { open: () => { throw new Error("denied"); } } as unknown as IDBFactory;
    const p = await openPersistence({ idb, ls: mem(), now: 5, tools });
    expect(p.kind).toBe("localStorage");
    expect(p.kind === "localStorage" && p.error).toMatch(/denied/);
  });
});

describe("requestPersistence", () => {
  it("asks once and remembers it", async () => {
    const shared = defaultWhole(tools).shared;
    const storage = { persist: vi.fn(async () => false), persisted: vi.fn(async () => false) } as unknown as StorageManager;
    expect(await requestPersistence(storage, shared)).toBe(true);
    expect(shared.settings.persistAsked).toBe(true);
    expect(await requestPersistence(storage, shared)).toBe(false);
    expect(storage.persist).toHaveBeenCalledTimes(1);
  });
  it("does not ask when already persistent or unsupported", async () => {
    const shared = defaultWhole(tools).shared;
    const storage = { persist: vi.fn(async () => true), persisted: vi.fn(async () => true) } as unknown as StorageManager;
    expect(await requestPersistence(storage, shared)).toBe(false);
    expect(storage.persist).not.toHaveBeenCalled();
    expect(await requestPersistence(undefined, shared)).toBe(false);
  });
});
