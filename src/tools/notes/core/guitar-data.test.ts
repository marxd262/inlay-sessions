import { describe, expect, it } from "vitest";
import { type AppState, defaultState, normalizeState, serialize } from "./store";

describe("guitar data", () => {
  it("defaults", () => {
    const s = defaultState().settings;
    expect(s.answerInput).toBe("keyboard");
    expect(s.targetMs.guitar).toBe(5000);
    expect(s.autoNextBy).toEqual({ keyboard: { on: false, okMs: 800, badMs: 1500 }, guitar: { on: true, okMs: 1500, badMs: 4000 } });
  });

  it("old autoNext: true is taken over; bad values fall back", () => {
    const raw = JSON.parse(JSON.stringify(defaultState()));
    delete raw.settings.autoNextBy;
    raw.settings.autoNext = true;
    raw.settings.answerInput = "kazoo";
    raw.settings.targetMs.guitar = -5;
    const s = (normalizeState(raw) as AppState).settings;
    expect(s.autoNextBy.keyboard.on).toBe(true);
    expect(s.autoNextBy.guitar).toEqual({ on: true, okMs: 1500, badMs: 4000 });
    expect(s.answerInput).toBe("keyboard");
    expect(s.targetMs.guitar).toBe(100); // clamped like the other targets
  });

  it("auto-next times are clamped to 0.5–10 s", () => {
    const raw = JSON.parse(JSON.stringify(defaultState()));
    raw.settings.autoNextBy = { keyboard: { on: true, okMs: 100, badMs: 1234 }, guitar: { on: false, okMs: 99_000, badMs: "x" } };
    const s = (normalizeState(raw) as AppState).settings;
    expect(s.autoNextBy.keyboard).toEqual({ on: true, okMs: 500, badMs: 1234 });
    expect(s.autoNextBy.guitar).toEqual({ on: false, okMs: 10_000, badMs: 4000 });
  });

  it("compact attempts keep the flags and read old 3-element rows", () => {
    const st = defaultState();
    st.cards["x"] = {
      attempts: [{ ts: 1000, ms: 900, correct: true }, { ts: 2000, ms: 2500, correct: false, input: "guitar", corrected: true }],
      total: 2, wrong: 1, firstSeen: 1000,
    };
    const json = serialize(st);
    expect(json).toContain("[1,900,1]");
    expect(json).toContain("[2,2500,0,3]");
    const back = (normalizeState(JSON.parse(json)) as AppState).cards["x"].attempts;
    expect(back[0]).toEqual({ ts: 1000, ms: 900, correct: true });
    expect(back[1]).toEqual({ ts: 2000, ms: 2500, correct: false, input: "guitar", corrected: true });
  });
});
