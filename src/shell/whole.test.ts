import { describe, expect, it } from "vitest";
import { mem } from "./testing/mem-storage";
import { testTool } from "./testing/test-tool";
import { defaultWhole, loadWhole, normalizeWhole, parseImport, serializeWhole, STORAGE_KEY } from "./whole";
import type { Whole } from "./types";

const tools = [testTool()];

describe("whole state", () => {
  it("defaults: shared settings and every tool's defaults", () => {
    const w = defaultWhole(tools);
    expect(w.version).toBe(1);
    expect(w.shared.settings).toMatchObject({ theme: "system", naming: "en", tracker: { auto: true, collapsed: false }, persistAsked: false });
    expect(w.shared.migrated).toEqual({});
    expect(w.tools.test).toEqual({ n: 0, rows: [] });
  });

  it("normalize fills missing fields one by one and keeps what is valid", () => {
    const w = normalizeWhole({ version: 1, shared: { settings: { lang: "de", theme: "neon" } }, tools: { test: { n: 3 } } }, tools) as Whole;
    expect(w.shared.settings.lang).toBe("de");
    expect(w.shared.settings.theme).toBe("system");
    expect(w.shared.practice.log).toEqual([]);
    expect(w.tools.test).toEqual({ n: 3, rows: [] });
  });

  it("drops practice entries whose tool key is not <tool>.<area> or shell", () => {
    const log = [[1, 2, "test.b"], [3, 4, "shell"], [5, 6, "Test.B"], [7, 8, 2], { start: 9000, end: 10000, tool: "test.other", id: 4 }];
    const w = normalizeWhole({ version: 1, shared: { practice: { log } }, tools: {} }, tools) as Whole;
    expect(w.shared.practice.log).toEqual([
      { start: 1000, end: 2000, tool: "test.b" }, { start: 3000, end: 4000, tool: "shell" }, { start: 9000, end: 10000, tool: "test.other", id: 4 },
    ]);
  });

  it("keeps the data of a tool that is not registered (never dropped)", () => {
    const w = normalizeWhole({ version: 1, shared: {}, tools: { gone: { x: 1 } } }, tools) as Whole;
    expect(w.tools.gone).toEqual({ x: 1 });
    expect(JSON.parse(serializeWhole(w, tools)).tools.gone).toEqual({ x: 1 });
  });

  it("serialize then normalize round-trips", () => {
    const w = defaultWhole(tools);
    w.shared.practice.log.push({ start: 1000, end: 5000, tool: "test.b" });
    w.shared.lastExport = 42;
    w.shared.migrated["old-test"] = 7;
    w.tools.test = { n: 2, rows: [1, 2] };
    expect(normalizeWhole(JSON.parse(serializeWhole(w, tools)), tools)).toEqual(w);
  });

  it("rejects input that is not this format", () => {
    expect(normalizeWhole({ version: 2 }, tools)).toEqual({ error: "badVersion" });
    expect(normalizeWhole(null, tools)).toEqual({ error: "badVersion" });
    expect(parseImport("{", tools)).toEqual({ error: "badJson" });
  });

  it("a corrupt save is backed up under its own key, never dropped", () => {
    const ls = mem({ [STORAGE_KEY]: "{broken" });
    const w = loadWhole(ls, tools, 99);
    expect(w).toEqual(defaultWhole(tools));
    expect(ls.getItem(`${STORAGE_KEY}.corrupt-99`)).toBe("{broken");
    expect(STORAGE_KEY).toBe("inlay-sessions.v1");
  });
});
