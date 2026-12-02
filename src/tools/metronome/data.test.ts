import { describe, expect, it } from "vitest";
import { defaultShared } from "../../shell/whole";
import { defaultState, type MetronomeState, normalizeState } from "./data";
import { metronomeLegacy } from "./legacy";
import { metronomeTool } from "./tool";

const ls = (entries: Record<string, string> = {}) =>
  ({ getItem: (k: string) => entries[k] ?? null, setItem: () => { throw new Error("the old app's storage is only read"); }, removeItem: () => { throw new Error("only read"); } }) as unknown as Storage;

describe("Inlay Metronome's stored part", () => {
  it("defaults are the old app's", () => {
    expect(defaultState()).toEqual({
      sound: "click", volume: 80, countInBeats: 0,
      pattern: { beats: 4, division: 1, preset: "quarter", levels: [3, 2, 2, 2] }, patternEditorOpen: true,
      metronome: { bpm: 120, percent: 100 },
      ramp: { startBpm: 80, stopBpm: 140, scaleMode: "percent", scaleAmount: 2, stepBars: 4 },
      practice: { baseBpm: 120, deltaPercent: 50, barsPerPhase: 1, breakBeats: 4 },
      lastMode: null,
    });
  });

  it("normalises field by field with the old app's limits; junk falls back", () => {
    const s = normalizeState({
      sound: "wood", volume: 140, countInBeats: 40, pattern: { beats: 99, division: 0, levels: "x" }, patternEditorOpen: false,
      metronome: { bpm: 5, percent: 300 },
      ramp: { startBpm: 1000, stopBpm: "x", scaleMode: "other", scaleAmount: -3, stepBars: 0 },
      practice: { baseBpm: 90, deltaPercent: 95, barsPerPhase: 2.4, breakBeats: 500 },
    }) as MetronomeState;
    expect(s.sound).toBe("wood");
    expect(s.volume).toBe(100);
    expect(s.countInBeats).toBe(16);
    expect(s.pattern).toMatchObject({ beats: 64, division: 1 });
    expect(s.pattern.levels).toHaveLength(64);
    expect(s.patternEditorOpen).toBe(false);
    expect(s.metronome).toEqual({ bpm: 20, percent: 150 });
    expect(s.ramp).toEqual({ startBpm: 400, stopBpm: 140, scaleMode: "percent", scaleAmount: 2, stepBars: 4 });
    expect(s.practice).toEqual({ baseBpm: 90, deltaPercent: 90, barsPerPhase: 2, breakBeats: 64 });
    expect(normalizeState("junk")).toHaveProperty("error");
    expect(normalizeState({})).toEqual(defaultState());
  });
});

describe("taking over the old metronome's settings", () => {
  it("nothing there: nothing to take over", async () => {
    expect(await metronomeLegacy.read({ ls: ls(), now: 0 })).toBeNull();
  });

  it("a save with the rhythm pattern keeps tempo, ramp, practice, sound, count-in and pattern", async () => {
    const old = {
      topBar: { soundStyle: "beep", volume: 60, activeTab: "ramp", theme: "pulse-field", countInBeats: 2, patternEditorOpen: false,
        pattern: { beats: 3, division: 2, preset: "custom", levels: [3, 0, 2, 1, 2, 1] } },
      metronome: { bpm: 96, percent: 85 },
      ramp: { startBpm: 70, stopBpm: 130, scaleMode: "fixed", scaleAmount: 5, stepBars: 2 },
      practice: { baseBpm: 150, deltaPercent: 30, barsPerPhase: 2, breakBeats: 2 },
    };
    const r = (await metronomeLegacy.read({ ls: ls({ guitarMetronomeSettings: JSON.stringify(old) }), now: 0 })) as { state: MetronomeState };
    expect(r.state).toEqual({
      sound: "beep", volume: 60, countInBeats: 2, patternEditorOpen: false,
      pattern: { beats: 3, division: 2, preset: "custom", levels: [3, 0, 2, 1, 2, 1] },
      metronome: { bpm: 96, percent: 85 }, ramp: old.ramp, practice: old.practice, lastMode: null,
    });
  });

  it("a save from before the pattern editor rebuilds meter and accents from subdivision and accents", async () => {
    const old = { topBar: { soundStyle: "click", volume: 80, subdivision: "eighths" }, metronome: { bpm: 100, percent: 100, timeSigNum: 3, accentPattern: [true, false, true] } };
    const r = (await metronomeLegacy.read({ ls: ls({ guitarMetronomeSettings: JSON.stringify(old) }), now: 0 })) as { state: MetronomeState };
    expect(r.state.pattern).toEqual({ beats: 3, division: 2, preset: "custom", levels: [3, 1, 2, 1, 3, 1] });
    expect(r.state.metronome.bpm).toBe(100);
  });

  it("a broken save is an error, never a crash", async () => {
    expect(await metronomeLegacy.read({ ls: ls({ guitarMetronomeSettings: "{not json" }), now: 0 })).toHaveProperty("error");
  });
});

describe("Inlay Metronome as a tool", () => {
  it("routes, practice areas and the tile", () => {
    expect(metronomeTool.id).toBe("metronome");
    expect(metronomeTool.text().name).toBe("Inlay Metronome");
    expect(Object.keys(metronomeTool.routes).sort()).toEqual(["", "practice", "ramp"]);
    expect(["", "ramp", "practice"].map(metronomeTool.area)).toEqual(["metronom", "ramp", "practice"]);
    expect(metronomeTool.text().areas).toEqual({ metronom: "Metronom", ramp: "Ramp", practice: "Practice" });
    expect(metronomeTool.summary!(defaultState(), defaultShared())).toBe("120 BPM · ♩ Viertel");
    expect(metronomeTool.legacy?.map((l) => l.id)).toEqual(["metronome"]);
  });

  it("after a run the tile says where to go on, and the tile and its key open that mode", () => {
    const st = (patch: (s: MetronomeState) => void) => {
      const s = defaultState();
      patch(s);
      return s;
    };
    const tile = (s: MetronomeState) => [metronomeTool.summary!(s, defaultShared()), metronomeTool.resume!(s)];
    expect(tile(defaultState())).toEqual(["120 BPM · ♩ Viertel", ""]); // never played
    expect(tile(st((s) => ((s.lastMode = "metronom"), (s.metronome.percent = 80))))).toEqual(["Weiter: Metronom 96 BPM", ""]);
    expect(tile(st((s) => (s.lastMode = "ramp")))).toEqual(["Weiter: Ramp 80 → 140 BPM", "ramp"]);
    expect(tile(st((s) => (s.lastMode = "practice")))).toEqual(["Weiter: Practice 60 ↔ 120 BPM", "practice"]);
  });

  it("the last mode is stored only when it is one of the three", () => {
    for (const [raw, want] of [["ramp", "ramp"], ["practice", "practice"], ["metronom", "metronom"], ["drill", null], [7, null], [undefined, null]] as const)
      expect((normalizeState({ lastMode: raw }) as MetronomeState).lastMode).toBe(want);
  });
});
