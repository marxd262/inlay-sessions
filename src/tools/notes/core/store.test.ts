import { describe, expect, it } from "vitest";
import { type AppState, CARD_MOTION, defaultState, normalizeState, serialize } from "./store";

// the shell stores and imports the whole state now; these read and write Notes' own part the same way
const parseImport = (text: string) => {
  try {
    return normalizeState(JSON.parse(text));
  } catch {
    return { error: "badJson" };
  }
};
const exportJson = serialize;

describe("store", () => {
  it("round-trips through the compact format", () => {
    const st = defaultState();
    st.settings.targetMs.pos2name = 2500;
    expect((parseImport(serialize(st)) as AppState).settings.targetMs.pos2name).toBe(2500);
  });
  it("rejects invalid imports", () => {
    expect(parseImport("nope")).toHaveProperty("error");
    expect(parseImport(JSON.stringify({ version: 2 }))).toHaveProperty("error");
    expect(parseImport(JSON.stringify({ version: 1, settings: {}, unlocked: {}, cards: [] }))).toHaveProperty("error");
  });
  it("fills and clamps missing settings", () => {
    const partial = parseImport(JSON.stringify({ version: 1, settings: { weakN: 2 }, unlocked: {}, cards: {} })) as AppState;
    expect(partial.settings.weakN).toBe(5);
    expect(partial.settings.drill.bpm).toBe(40);
    expect(partial.settings.targetMs.name2pos).toBe(3000);
  });
  it("round-trips export/import", () => {
    const st = defaultState();
    expect(parseImport(exportJson(st))).toEqual(st);
  });
});

describe("store v2: full history, compact format", () => {
  const withAttempt = () => {
    const st = defaultState();
    st.cards["gtr6-std:pos2name:0:0"] = { attempts: [{ ts: 1764500000000, ms: 1234, correct: true }], total: 1, wrong: 0, firstSeen: 1764500000000 };
    return st;
  };
  it("serializes attempts as [s, ms, 1|0]", () => {
    expect(serialize(withAttempt())).toContain('"attempts":[[1764500000,1234,1]]');
  });
  it("round-trips the compact format", () => {
    const back = parseImport(serialize(withAttempt())) as AppState;
    expect(back.cards["gtr6-std:pos2name:0:0"].attempts).toEqual([{ ts: 1764500000000, ms: 1234, correct: true }]);
    expect(back.version).toBe(2);
  });
  it("migrates v1 object attempts", () => {
    const v1 = { version: 1, settings: {}, unlocked: {}, cards: { x: { attempts: [{ ts: 5000, ms: 900, correct: false }], total: 1, wrong: 1, firstSeen: 5000 } } };
    const st = parseImport(JSON.stringify(v1)) as AppState;
    expect(st.version).toBe(2);
    expect(st.cards.x.attempts).toEqual([{ ts: 5000, ms: 900, correct: false }]);
  });
  it("defaults autoNext to false", () => {
    expect(defaultState().settings.autoNextBy.keyboard.on).toBe(false);
  });
});

describe("card types", () => {
  it("default: both directions, no zones", () => {
    expect(defaultState().settings.cardTypes).toEqual(["pos2name", "name2pos"]);
  });
  it("takes over the old directions setting", () => {
    const one = parseImport(JSON.stringify({ version: 2, settings: { directions: "name2pos" }, unlocked: {}, cards: {} })) as AppState;
    expect(one.settings.cardTypes).toEqual(["name2pos"]);
    const both = parseImport(JSON.stringify({ version: 2, settings: { directions: "both" }, unlocked: {}, cards: {} })) as AppState;
    expect(both.settings.cardTypes).toEqual(["pos2name", "name2pos"]);
  });
  it("keeps valid selections and never ends up empty", () => {
    const z = parseImport(JSON.stringify({ version: 2, settings: { cardTypes: ["zone", "zone", "x"] }, unlocked: {}, cards: {} })) as AppState;
    expect(z.settings.cardTypes).toEqual(["zone"]);
    const none = parseImport(JSON.stringify({ version: 2, settings: { cardTypes: [] }, unlocked: {}, cards: {} })) as AppState;
    expect(none.settings.cardTypes).toEqual(["pos2name", "name2pos"]);
  });
});

describe("text2name in settings", () => {
  it("text2name is a valid card type in saved and imported settings", () => {
    const s = parseImport(JSON.stringify({ version: 2, settings: { cardTypes: ["text2name", "zone"] }, unlocked: {}, cards: {} })) as AppState;
    expect(s.settings.cardTypes).toEqual(["text2name", "zone"]);
    expect(defaultState().settings.cardTypes).toEqual(["pos2name", "name2pos"]);
  });
});

describe("sound setting", () => {
  it("sound setting defaults on and survives normalisation", () => {
    expect(defaultState().settings.sound).toBe(true);
    const off = parseImport(JSON.stringify({ version: 2, settings: { sound: false }, unlocked: {}, cards: {} })) as AppState;
    expect(off.settings.sound).toBe(false);
    const bad = parseImport(JSON.stringify({ version: 2, settings: { sound: "x" }, unlocked: {}, cards: {} })) as AppState;
    expect(bad.settings.sound).toBe(true);
    const missing = parseImport(JSON.stringify({ version: 2, settings: {}, unlocked: {}, cards: {} })) as AppState;
    expect(missing.settings.sound).toBe(true);
  });
});

describe("allnote in settings", () => {
  it("allnote is a valid card type in imports", () => {
    const s = parseImport(JSON.stringify({ version: 2, settings: { cardTypes: ["allnote", "zone"] }, unlocked: {}, cards: {} })) as AppState;
    expect(s.settings.cardTypes).toEqual(["zone", "allnote"]);
  });
});

describe("card speed", () => {
  const back = (cardMotion: unknown) => {
    const raw = JSON.parse(serialize(defaultState()));
    raw.settings.cardMotion = cardMotion;
    return (normalizeState(raw) as ReturnType<typeof defaultState>).settings.cardMotion;
  };
  it("is calm unless a known speed was chosen", () => {
    expect([back(undefined), back("warp"), back("off"), back("fast")]).toEqual(["calm", "calm", "off", "fast"]);
    expect(CARD_MOTION[defaultState().settings.cardMotion]).toBe(420);
  });
});

describe("the filter of the free practice", () => {
  const back = (filter: unknown) => {
    const raw = JSON.parse(serialize(defaultState()));
    raw.settings.filter = filter;
    return (normalizeState(raw) as AppState).settings.filter;
  };
  const all = { pcs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], strings: [0, 1, 2, 3, 4, 5] };
  it("starts with everything, also for a save from before it existed", () => {
    expect(defaultState().settings.filter).toEqual(all);
    expect(back(undefined)).toEqual(all);
  });
  it("keeps a valid choice, sorted and without doubles or values that do not exist", () => {
    expect(back({ pcs: [7, 0, 7, 12, "3", -1], strings: [5, 0, 6] })).toEqual({ pcs: [0, 7], strings: [0, 5] });
  });
  it("falls back per field when nothing valid is left", () => {
    expect(back({ pcs: [], strings: [2] })).toEqual({ pcs: all.pcs, strings: [2] });
    expect(back({ pcs: "x", strings: [99] })).toEqual(all);
  });
});
