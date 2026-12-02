// Phase 4 comparison: the detector setting decides which function reads the pitch, in the tracker and in Notes' answers.
import { describe, expect, it, vi } from "vitest";
import { GuitarAnswers } from "./guitar-answers";
import { GATE_DB, NoteTracker } from "../../../shared/audio/note-tracker";
import { tone } from "../../../shared/audio/test-signals";

const calls = vi.hoisted(() => ({ yin: 0, mcleod: 0 }));
vi.mock("../../../shared/audio/pitch", async (orig) => {
  const m = await orig<typeof import("../../../shared/audio/pitch")>();
  const yin: typeof m.yin = (...a) => (calls.yin++, m.yin(...a));
  const mcleod: typeof m.mcleod = (...a) => (calls.mcleod++, m.mcleod(...a));
  return { ...m, yin, mcleod, detector: (d: "yin" | "pitchy") => (d === "pitchy" ? mcleod : yin) };
});

const quiet = new Float32Array(2048);
const run = (nt: { frame(b: Float32Array, t: number): unknown }) => {
  nt.frame(quiet, 0);
  for (const t of [16, 32, 48]) nt.frame(tone(110), t);
};

describe("the detector switch", () => {
  it("pitchy reads the pitch when chosen; YIN stays the default", () => {
    calls.yin = calls.mcleod = 0;
    run(new NoteTracker(48000, GATE_DB, 440, "pitchy"));
    expect(calls).toEqual({ yin: 0, mcleod: 3 });
    calls.yin = calls.mcleod = 0;
    run(new NoteTracker(48000));
    expect(calls).toEqual({ yin: 3, mcleod: 0 });
  });

  it("Notes' guitar answers use the chosen detector", () => {
    calls.yin = calls.mcleod = 0;
    run(new GuitarAnswers(48000, { warmupMs: 0, detector: "pitchy" }));
    expect(calls.mcleod).toBeGreaterThan(0);
    expect(calls.yin).toBe(0);
  });
});
