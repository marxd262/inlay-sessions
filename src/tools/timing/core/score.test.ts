import { describe, expect, it } from "vitest";
import { EXERCISES, planOf, type Plan } from "./plan";
import { match, passCount, refFor, scoreGrund, scoreP } from "./score";

/** Strokes at beat.t + off(beat), skipping null. */
const strokes = (p: Plan, off: (i: number) => number | null) => p.beats.flatMap((b) => (off(b.i) === null ? [] : [b.t + off(b.i)!]));
/** Position of a beat inside its pause (0-based), or -1 for a click beat. */
const inPause = (p: Plan, i: number) => {
  if (p.beats[i].click) return -1;
  let j = i;
  while (j > 0 && !p.beats[j - 1].click) j--;
  return i - j;
};
const afterPause = (p: Plan, i: number) => i > 0 && p.beats[i].click && !p.beats[i - 1].click;

describe("matching strokes to beats", () => {
  it("every stroke on its beat gives its offset", () => {
    const p = planOf(EXERCISES.p3, 80, 0);
    expect(match(p, strokes(p, () => -12))).toEqual(p.beats.map(() => -12));
  });

  it("a stroke outside half a beat of a click beat is no match", () => {
    const p = planOf(EXERCISES.grund, 80, 0);
    expect(match(p, [p.beats[3].t + 400])[3]).toBeNull();
  });

  it("two strokes in one window: the nearer counts, the other does not take the neighbour", () => {
    const p = planOf(EXERCISES.grund, 80, 0);
    const offs = match(p, [p.beats[5].t + 5, p.beats[5].t + 40]);
    expect(offs[5]).toBe(5);
    expect(offs[6]).toBeNull();
  });

  it("in a long pause the match follows the player past half a beat", () => {
    const p = planOf(EXERCISES.p5, 160, 0);
    expect(p.spb).toBe(375);
    const want = (i: number) => (inPause(p, i) >= 0 ? -3 * (inPause(p, i) + 1) : afterPause(p, i) ? -195 : i < 4 ? 0 : -20);
    const offs = match(p, strokes(p, want));
    p.beats.forEach((b, i) => expect(offs[i]).toBeCloseTo(want(i), 2));
    const r = scoreP(p, strokes(p, want), { mean: 0, sd: 5 });
    expect(r.pauses[0].reentry).toBeCloseTo(-195, 2);
  });
});

describe("Grundbeat", () => {
  it("a reference only from 24 of 32 strokes", () => {
    const p = planOf(EXERCISES.grund, 80, 0);
    expect(scoreGrund(p, strokes(p, (i) => (i < 24 ? -12 : null))).ref).toEqual({ mean: -12, sd: 0 });
    const few = scoreGrund(p, strokes(p, (i) => (i < 23 ? -12 : null)));
    expect(few.ref).toBeNull();
    expect(few).toMatchObject({ found: 23, total: 32 });
  });
});

describe("pause series", () => {
  it("p3 with a reference: re-entries, tempo, lean, pass", () => {
    const p = planOf(EXERCISES.p3, 80, 0);
    const want = (i: number) => (inPause(p, i) >= 0 ? -12 - 2 * (inPause(p, i) + 1) : afterPause(p, i) ? -46 : -12);
    const r = scoreP(p, strokes(p, want), { mean: -12, sd: 9 });
    expect(r.pauses).toHaveLength(3);
    for (const x of r.pauses) {
      expect(x.reentry).toBeCloseTo(-34, 5);
      expect(x.slope).toBeCloseTo(-2, 5);
    }
    expect(r.pass).toBe(false);
    expect(r.lean).toBe("rush");
    expect(r.tempo!).toBeCloseTo(60000 / 748, 2);
    expect(r.worst).toBeCloseTo(-34, 5);
    expect(r.ownRef).toBe(false);
    expect(r).toMatchObject({ found: 80, total: 80 });
  });

  it("p3 without a reference: the click bars minus the first bar after each pause", () => {
    const p = planOf(EXERCISES.p3, 80, 0);
    const firstBarAfter = new Set(p.beats.filter((b, i) => afterPause(p, i)).map((b) => b.bar));
    const r = scoreP(p, strokes(p, (i) => (p.beats[i].click ? (firstBarAfter.has(p.beats[i].bar) ? -40 : -10) : -10)), null);
    expect(r.ref.mean).toBeCloseTo(-10, 5);
    expect(r.ownRef).toBe(true);
    expect(r.pauses[0].reentry).toBeCloseTo(-30, 5);
    expect(r.pass).toBe(true);
  });

  it("a missing re-entry fails the round", () => {
    const p = planOf(EXERCISES.p1, 80, 0);
    const r = scoreP(p, strokes(p, (i) => (afterPause(p, i) && p.beats[i].bar === 4 ? null : 0)), { mean: 0, sd: 5 });
    expect(r.pauses[0].reentry).toBeNull();
    expect(r.pass).toBe(false);
  });

  it("no pause with two strokes: no tempo", () => {
    const p = planOf(EXERCISES.p1, 80, 0);
    const r = scoreP(p, strokes(p, (i) => (p.beats[i].click ? 0 : null)), { mean: 0, sd: 5 });
    expect(r.tempo).toBeNull();
    expect(r.lean).toBeNull();
  });
});

describe("reference and passing", () => {
  const NOW = new Date("2026-12-15T18:00:00").getTime(), H = 3600_000;
  const run = (o: Partial<{ ts: number; bpm: number; input: "guitar" | "mouse" | "keys"; mean: number }>) => ({
    ts: o.ts ?? NOW - H, ex: "grund", bpm: o.bpm ?? 80, input: o.input ?? "mouse", ref: { mean: o.mean ?? -12, sd: 9 },
  });

  it("refFor: today, same input, within 15 BPM, the newest", () => {
    const runs = [
      run({ ts: NOW - 30 * H, mean: -1 }), // yesterday
      run({ input: "keys", mean: -2 }),
      run({ bpm: 96, mean: -3 }),
      run({ ts: NOW - 3 * H, bpm: 95, mean: -4 }),
      run({ ts: NOW - 2 * H, bpm: 65, mean: -5 }),
      { ...run({ ts: NOW - H / 2 }), ref: null }, // too few strokes
    ];
    expect(refFor(runs, "mouse", 80, NOW)).toEqual({ mean: -5, sd: 9, bpm: 65 });
    expect(refFor(runs, "guitar", 80, NOW)).toBeNull();
  });

  it("passCount counts in a row from the end, or in total; null never passes", () => {
    const r = (pass: boolean | null) => ({ pass });
    expect(passCount([r(true), r(false), r(true), r(true)], true)).toBe(2);
    expect(passCount([r(true), r(false), r(true), r(true)], false)).toBe(3);
    expect(passCount([r(true), r(null)], true)).toBe(0);
  });
});
