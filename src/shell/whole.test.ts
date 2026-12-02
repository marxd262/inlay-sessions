import { afterEach, describe, expect, it, vi } from "vitest";
import { mem } from "./testing/mem-storage";
import { testTool } from "./testing/test-tool";
import { defaultWhole, loadWhole, normalizeSettings, normalizeWhole, parseImport, preferredLang, serializeWhole, STORAGE_KEY } from "./whole";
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

  it("an export of an old app goes through that tool's legacy import", () => {
    const w = parseImport(JSON.stringify({ oldTest: { n: 5 } }), tools) as Whole;
    expect(w.tools.test).toEqual({ n: 5, rows: [] });
    expect(w.version).toBe(1);
  });

  it("rejects input that is not this format", () => {
    expect(normalizeWhole({ version: 2 }, tools)).toEqual({ error: "badVersion" });
    expect(normalizeWhole(null, tools)).toEqual({ error: "badVersion" });
    // a version number alone is no backup: importing it would replace everything with defaults
    expect(parseImport(JSON.stringify({ version: 1 }), tools)).toHaveProperty("error");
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

// moved from NoteLearner's store tests: these settings and the log belong to the shell now
describe("guitar calibration", () => {
  it("defaults: DI, nothing measured, A4 440", () => {
    expect(defaultWhole(tools).shared.settings.calibration).toEqual({ inputType: "di", floorRms: null, latencySec: null, bleed: null, bleedMeasured: false, a4: 440 });
  });

  it("keeps values inside their ranges, including the edges", () => {
    const c = normalizeSettings({ calibration: { inputType: "mic", floorRms: 1, latencySec: -1, bleed: { startSec: 0.01, endSec: 0.09 }, bleedMeasured: true, a4: 450 } }).calibration;
    expect(c).toEqual({ inputType: "mic", floorRms: 1, latencySec: -1, bleed: { startSec: 0.01, endSec: 0.09 }, bleedMeasured: true, a4: 450 });
    expect(normalizeSettings({ calibration: { floorRms: 0, latencySec: 1, a4: 430 } }).calibration).toMatchObject({ floorRms: 0, latencySec: 1, a4: 430 });
  });

  it("replaces values outside their ranges and a broken bleed", () => {
    const c = normalizeSettings({ calibration: { inputType: "usb", floorRms: 1.5, latencySec: -1.2, bleed: { startSec: "x", endSec: 0.1 }, bleedMeasured: "yes", a4: 452 } }).calibration;
    expect(c).toEqual({ inputType: "di", floorRms: null, latencySec: null, bleed: null, bleedMeasured: false, a4: 440 });
    expect(normalizeSettings({ calibration: "junk" }).calibration.a4).toBe(440);
    // the click bleed window: 0 … 1 s after the click, its end not before its start
    for (const bleed of [{ startSec: -0.1, endSec: 0.05 }, { startSec: 0.05, endSec: 0.01 }, { startSec: 0.01, endSec: 3 }])
      expect(normalizeSettings({ calibration: { bleed } }).calibration.bleed, JSON.stringify(bleed)).toBeNull();
  });
});

describe("pitch detector setting", () => {
  it("pitchy by default (compared on the Helix: as reliable, faster); YIN is kept; anything else falls back to pitchy", () => {
    expect(defaultWhole(tools).shared.settings.input.detector).toBe("pitchy");
    expect(normalizeSettings({ input: { detector: "yin" } }).input.detector).toBe("yin");
    expect(normalizeSettings({ input: { detector: "crepe" } }).input.detector).toBe("pitchy");
    expect(normalizeSettings({ input: {} }).input.detector).toBe("pitchy");
  });
});

describe("locale settings", () => {
  afterEach(() => vi.unstubAllGlobals());
  const browser = (languages: string[]) => vi.stubGlobal("navigator", { languages, language: languages[0] });

  it("preferredLang: the first supported language of the browser's list, else English", () => {
    expect(preferredLang(["de-AT", "en"])).toBe("de");
    expect(preferredLang(["en-GB", "de"])).toBe("en");
    expect(preferredLang(["fr-FR", "de-CH", "en"])).toBe("de");
    expect(preferredLang(["fr", "es"])).toBe("en");
    expect(preferredLang(["DE"])).toBe("de");
    expect(preferredLang([])).toBe("en");
  });
  it("a new state takes the browser language, English note names", () => {
    browser(["de-DE", "en"]);
    expect(defaultWhole(tools).shared.settings).toMatchObject({ lang: "de", naming: "en" });
    browser(["fr-FR"]);
    expect(defaultWhole(tools).shared.settings.lang).toBe("en");
  });
  it("without a navigator the default is English", () => {
    vi.stubGlobal("navigator", undefined);
    expect(defaultWhole(tools).shared.settings.lang).toBe("en");
  });
  it("keeps valid values and replaces invalid ones; a saved language beats the browser", () => {
    browser(["de-DE"]);
    const ok = parseImport(JSON.stringify({ version: 1, shared: { settings: { lang: "en", naming: "solfege" } }, tools: {} }), tools) as Whole;
    expect(ok.shared.settings).toMatchObject({ lang: "en", naming: "solfege" });
    const bad = parseImport(JSON.stringify({ version: 1, shared: { settings: { lang: "fr", naming: "x" } }, tools: {} }), tools) as Whole;
    expect(bad.shared.settings).toMatchObject({ lang: "de", naming: "en" });
  });
});

describe("practice log storage", () => {
  it("defaults: empty log, auto tracking on, bar expanded, no export yet", () => {
    const w = defaultWhole(tools);
    expect(w.shared.practice.log).toEqual([]);
    expect(w.shared.settings.tracker).toEqual({ auto: true, collapsed: false });
    expect(w.shared.lastExport).toBeNull();
  });
  it("stores the log compactly and round-trips it", () => {
    const w = defaultWhole(tools);
    w.shared.practice.log.push({ start: 1764500000000, end: 1764500060000, tool: "test.b" });
    w.shared.practice.stopwatch = { acc: 5000, since: null };
    const text = serializeWhole(w, tools);
    expect(text).toContain('"log":[[1764500000,1764500060,"test.b"]]');
    const back = parseImport(text, tools) as Whole;
    expect(back.shared.practice.log).toEqual([{ start: 1764500000000, end: 1764500060000, tool: "test.b" }]);
    expect(back.shared.practice.stopwatch).toEqual({ acc: 5000, since: null });
  });
  it("states without practice get an empty one; junk entries are dropped", () => {
    const old = parseImport(JSON.stringify({ version: 1, shared: {}, tools: {} }), tools) as Whole;
    expect(old.shared.practice.log).toEqual([]);
    const junk = parseImport(JSON.stringify({ version: 1, shared: { practice: { log: [[1, 2, 9], "x", [5, 3, "test.b"], [1, 2, "test.b"]] } }, tools: {} }), tools) as Whole;
    expect(junk.shared.practice.log).toEqual([{ start: 1000, end: 2000, tool: "test.b" }]);
  });
});

describe("storage edge cases", () => {
  it("a corrupt state still loads when the backup cannot be written", () => {
    const full = mem({ [STORAGE_KEY]: "{kaputt" });
    full.setItem = () => { throw new Error("QuotaExceededError"); };
    expect(loadWhole(full, tools, 1)).toEqual(defaultWhole(tools));
  });
});

describe("the guitar input setting (shared)", () => {
  const settingsOf = (input: unknown) => (normalizeWhole({ version: 1, shared: { settings: { input } }, tools: {} }, tools) as Whole).shared.settings.input;
  // moved from Notes' guitar-test and gate tests
  it("defaults and normalisation", () => {
    expect(defaultWhole(tools).shared.settings.input).toEqual({ deviceId: null, deviceLabel: null, channel: 1, gateDb: -50, detector: "pitchy" });
    expect(settingsOf({ deviceId: 5, deviceLabel: "Helix", channel: 99 })).toEqual({ deviceId: null, deviceLabel: "Helix", channel: 1, gateDb: -50, detector: "pitchy" });
    expect(settingsOf({ deviceId: "a", deviceLabel: null, channel: 7 }).channel).toBe(7);
  });
  it("gateDb is normalised to -80…-10 as a whole number, default -50", () => {
    expect(settingsOf({ gateDb: 5 }).gateDb).toBe(-10);
    expect(settingsOf({ gateDb: -200 }).gateDb).toBe(-80);
    expect(settingsOf({ gateDb: "x" }).gateDb).toBe(-50);
    expect(settingsOf({ gateDb: -42.6 }).gateDb).toBe(-43);
    expect(settingsOf({}).gateDb).toBe(-50);
  });
  it("lifts a tool's input setting into the shared part when the shared part has none", () => {
    const tool = testTool();
    tool.liftShared = (raw) => ((raw as { input?: unknown })?.input ? { input: (raw as { input: never }).input } : {});
    const input = { deviceId: "x", deviceLabel: "Helix", channel: 2, gateDb: -40 };
    const lifted = normalizeWhole({ version: 1, shared: { settings: {} }, tools: { test: { n: 1, input } } }, [tool]) as Whole;
    expect(lifted.shared.settings.input).toEqual({ ...input, detector: "pitchy" }); // stored before the setting existed
    const kept = normalizeWhole({ version: 1, shared: { settings: { input: { ...input, deviceId: "y" } } }, tools: { test: { n: 1, input } } }, [tool]) as Whole;
    expect(kept.shared.settings.input.deviceId).toBe("y");
  });
});

