import { describe, expect, it } from "vitest";
import { tone } from "./test-signals";
import { strobeStep, Tuning } from "./tuning";

const O = { gateDb: -50, a4: 440, detector: "pitchy" } as const;
const hz = (midi: number, cents = 0, a4 = 440) => a4 * 2 ** ((midi - 69 + cents / 100) / 12);
const A2 = 45, E2 = 40, FS2 = 42;
const quiet = new Float32Array(2048);
/** Feeds n frames of 16 ms; the last reading. */
function play(t: Tuning, buf: Float32Array, n = 20, from = { t: 0 }) {
  let r = null as ReturnType<Tuning["frame"]>;
  for (let i = 0; i < n; i++) r = t.frame(buf, (from.t += 16));
  return r;
}

describe("tuning", () => {
  it("reads parts of a cent", () => {
    const r = play(new Tuning(48000, O), tone(hz(A2, 1.4)))!;
    expect(r.midi).toBe(A2);
    expect(r.cents).toBeGreaterThan(1.05);
    expect(r.cents).toBeLessThan(1.75);
    expect(Number.isInteger(r.cents)).toBe(false);
    expect(r.fine).toBeCloseTo(r.cents, 1);
  });
  it("follows the concert pitch", () => {
    expect(play(new Tuning(48000, { ...O, a4: 442 }), tone(442))!.cents).toBeCloseTo(0, 0);
    const r = play(new Tuning(48000, O), tone(442))!;
    expect(r.midi).toBe(69);
    expect(r.cents).toBeCloseTo(7.85, 0);
  });
  it("a new note starts afresh", () => {
    const t = new Tuning(48000, O), clock = { t: 0 };
    play(t, tone(hz(E2, 20)), 20, clock);
    const r = play(t, tone(hz(A2, -10)), 4, clock)!;
    expect(r.midi).toBe(A2);
    expect(r.cents).toBeCloseTo(-10, 0);
    expect(r.fine).toBeCloseTo(-10, 0);
  });
  it("silence empties it", () => {
    const t = new Tuning(48000, O), clock = { t: 0 };
    play(t, tone(hz(A2, 30)), 20, clock);
    expect(play(t, quiet, 1, clock)).toBeNull();
    expect(play(t, tone(hz(A2, -20)), 4, clock)!.cents).toBeCloseTo(-20, 0);
  });
  it("a pluck of the same string does not blink", () => {
    const t = new Tuning(48000, O), clock = { t: 0 };
    play(t, tone(hz(A2, 10)).map((v) => v * 0.05), 20, clock);
    const r = t.frame(tone(hz(A2, 10)), (clock.t += 16)); // much louder: the tracker starts over
    expect(r?.midi).toBe(A2);
    expect(r!.cents).toBeCloseTo(10, 0);
  });
  it("an overtone does not change the note", () => {
    const t = new Tuning(48000, O), clock = { t: 0 };
    play(t, tone(hz(FS2)), 20, clock);
    expect(play(t, tone(hz(FS2 + 24, 4)), 10, clock)!.midi).toBe(FS2);
  });
  it("the strobe runs with the deviation and stands close to the note", () => {
    expect([0, 0.6, -0.6].map((c) => strobeStep(c, 1000))).toEqual([0, 0, 0]);
    expect(strobeStep(20, 1000)).toBeCloseTo(110);
    expect(strobeStep(-2, 1000)).toBeCloseTo(-11);
  });
});
