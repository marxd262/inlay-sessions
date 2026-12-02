import { describe, expect, it } from "vitest";
import { GATE_DB, NoteTracker } from "./note-tracker";
import { noise, tone } from "./test-signals";

const quiet = new Float32Array(2048);

describe("NoteTracker", () => {
  it("a note becomes stable on the 3rd equal frame, with the time since the onset", () => {
    const nt = new NoteTracker(48000);
    nt.frame(quiet, 0);
    expect(nt.frame(tone(110), 16).stable).toBeNull();
    nt.frame(tone(110), 32);
    const f3 = nt.frame(tone(110), 48);
    expect(f3.stable).toBe(45);
    expect(f3.detectionMs).toBe(32);
    expect(nt.frame(tone(110), 64).detectionMs).toBeNull();
  });

  it("the note and its cents follow the concert pitch A4 (shared calibration); 440 Hz when none is given", () => {
    const at442 = new NoteTracker(48000, GATE_DB, 442);
    at442.frame(quiet, 0);
    let f = at442.frame(tone(442), 16);
    for (const t of [32, 48]) f = at442.frame(tone(442), t);
    expect(f.stable).toBe(69);
    expect(f.cents).toBe(0);
    const at440 = new NoteTracker(48000);
    at440.frame(quiet, 0);
    for (const t of [16, 32]) at440.frame(tone(442), t);
    expect(at440.frame(tone(442), 48).cents).toBe(8); // 442 Hz is 7.85 c above A4 = 440
  });

  it("with pitchy as detector a note becomes stable the same way (Phase 4 comparison)", () => {
    const nt = new NoteTracker(48000, GATE_DB, 440, "pitchy");
    nt.frame(quiet, 0);
    for (const t of [16, 32]) nt.frame(tone(110), t);
    const f = nt.frame(tone(110), 48);
    expect(f.stable).toBe(45);
    expect(f.detectionMs).toBe(32);
  });

  it.each(["yin", "pitchy"] as const)("%s: a ringing note that flips to its overtone two octaves up keeps its octave (F#2 on the low E, 2nd fret)", (method) => {
    const nt = new NoteTracker(48000, GATE_DB, 440, method);
    nt.frame(quiet, 0);
    let t = 0;
    for (let i = 0; i < 3; i++) nt.frame(tone(92.5), (t += 16));
    expect(nt.frame(tone(92.5), (t += 16)).stable).toBe(42);
    // the fundamental fades, the 4th harmonic remains: same level, so no new pluck
    for (let i = 0; i < 5; i++) {
      const f = nt.frame(tone(370), (t += 16));
      expect([f.stable, f.fresh, f.onset]).toEqual([42, false, false]);
    }
    // a real F#4, plucked after a pause, is F#4
    for (let i = 0; i < 10; i++) nt.frame(quiet, (t += 16));
    let f = nt.frame(tone(370), (t += 16));
    for (let i = 0; i < 2; i++) f = nt.frame(tone(370), (t += 16));
    expect(f.stable).toBe(66);
  });

  it("below the gate nothing is shown", () => {
    const nt = new NoteTracker(48000);
    const f = nt.frame(tone(110).map((v) => v * 0.001), 0);
    expect(f.hz).toBeNull();
    expect(f.stable).toBeNull();
  });

  it("re-plucking the same note measures again", () => {
    const nt = new NoteTracker(48000);
    let t = 0;
    nt.frame(quiet, t);
    for (let i = 0; i < 4; i++) nt.frame(tone(110), (t += 16));
    nt.frame(tone(110).map((v) => v * 0.05), (t += 16));
    nt.frame(tone(110), (t += 16));
    nt.frame(tone(110), (t += 16));
    expect(nt.frame(tone(110), (t += 16)).detectionMs).toBe(32);
  });

  it("an onset without a stable note is dropped after 1000 ms", () => {
    const nt = new NoteTracker(48000);
    nt.frame(quiet, 0);
    for (let t = 16; t <= 1040; t += 16) nt.frame(noise(), t);
    nt.frame(tone(110), 1056);
    nt.frame(tone(110), 1072);
    const f = nt.frame(tone(110), 1088);
    expect(f.stable).toBe(45);
    expect(f.detectionMs).toBeNull();
  });
});
