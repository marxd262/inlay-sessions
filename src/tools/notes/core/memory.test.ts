import { afterEach, describe, expect, it } from "vitest";
import { CAP_DAYS, dueAt, dueByCap, gradeOf, type Grade, type Memory, memoryOf, nextMemory, recallAt } from "./memory";
import { type Attempt, type CardStats, setGuitarScale } from "./stats";

const DAY = 86_400_000;
const T0 = 1_765_000_000_000;

// Printed by ts-fsrs 6.0.1 (FSRS7Algorithm, default weights), never by our own code:
// [grade, days since the previous answer, stability, stabilityFast, difficulty, recall after 1 day, after 10 days]
type Row = [Grade, number, number, number, number, number, number];
const REF: Record<string, Row[]> = {
  good: [
    [3, 0, 3.9221, 3.13768, 3.53072398, 0.937199838005371, 0.8698030218174274],
    [3, 3, 9.84870507, 163.40433519, 3.49771674, 0.9750974409189688, 0.9329148098187711],
    [3, 14, 23.6484069, 530.1230687, 3.46503957, 0.9886036079659377, 0.9657223800139825],
    [3, 30, 50.43065655, 1016.80403521, 3.43268918, 0.9941204754451866, 0.9814268045082775],
    [3, 30, 82.4305731, 1519.67235739, 3.40066229, 0.99625577899995, 0.9877000888063736],
  ],
  lapseThenMinutes: [
    [1, 0, 0.1104, 0.08832, 6.1686, 0.5247893587343055, 0.4288097886023495],
    [3, 10 / 86400, 0.30657485, 4.80974393, 6.109214, 0.7005164260925506, 0.5771272441815724],
    [3, 0.1, 1.03973446, 56.39924403, 6.05042186, 0.8508001774344549, 0.7229940806638899],
    [3, 1, 2.94415723, 166.49600516, 5.99221764, 0.9255824119772651, 0.821397002458763],
  ],
  mixed: [
    [2, 0, 2.2395, 1.7916, 5.26127831, 0.8879016791775929, 0.7904201497873364],
    [3, 0.5, 5.20324585, 84.45815954, 5.21096553, 0.9485430003104656, 0.8727727449981594],
    [1, 5, 1.51089138, 0.721329, 9.0534872, 0.778474797629983, 0.6610759267074168],
    [2, 1, 2.60007937, 17.49815475, 9.34847359, 0.849412880098904, 0.7284711626269774],
    [3, 30, 6.6598165, 85.6466746, 9.25728886, 0.9228397708044511, 0.8224188073847832],
  ],
  sameMoment: [
    [3, 0, 3.9221, 3.13768, 3.53072398, 0.937199838005371, 0.8698030218174274],
    [3, 0, 3.92275425, 3.13768, 3.49771674, 0.9374840995733786, 0.8703517242931952],
    [3, 0, 3.9234115, 3.13768, 3.46503957, 0.9377643845315318, 0.8708937568059326],
  ],
};

/** Good answers with these gaps in days; the first one at T0. */
const goods = (...gaps: number[]): Memory => {
  let ts = T0;
  let m = nextMemory(null, 3, ts);
  for (const g of gaps) m = nextMemory(m, 3, (ts += g * DAY));
  return m;
};
const at = (ms: number, over: Partial<Attempt> = {}): Attempt => ({ ts: T0, ms, correct: true, ...over });
const stats = (...attempts: Attempt[]): CardStats => ({ attempts, total: attempts.length, wrong: 0, firstSeen: T0 });

describe("FSRS-7 memory", () => {
  afterEach(() => setGuitarScale({ name2pos: 1, guitar: 1 }));

  it.each(Object.entries(REF))("matches ts-fsrs 6.0.1: %s", (_, rows) => {
    let m: Memory | null = null;
    let ts = 0; // from zero, so that gaps of seconds are not lost in the size of a real timestamp
    for (const [g, days, s, fast, d, r1, r10] of rows) {
      ts += days * DAY;
      m = nextMemory(m, g, ts);
      expect(m.s).toBeCloseTo(s, 5);
      expect(m.fast).toBeCloseTo(fast, 5);
      expect(m.d).toBeCloseTo(d, 5);
      expect(recallAt(m, ts + DAY)).toBeCloseTo(r1, 5);
      expect(recallAt(m, ts + 10 * DAY)).toBeCloseTo(r10, 5);
    }
  });
  it("first answers start from the official values", () => {
    expect(nextMemory(null, 3, T0)).toMatchObject({ s: 3.9221, fast: 3.13768, last: T0 });
    expect(nextMemory(null, 1, T0)).toMatchObject({ s: 0.1104, d: 6.1686 });
  });
  it("grades by time: twice the target is as good as forgotten", () => {
    const g = (ms: number, correct = true) => gradeOf(at(ms, { correct }), 3000);
    expect([g(3000), g(3001), g(5999), g(6000), g(7000), g(500, false)]).toEqual([3, 2, 2, 1, 1, 1]);
  });
  it("reads guitar times against the guitar target", () => {
    setGuitarScale({ name2pos: 3000, guitar: 5000 });
    expect(gradeOf(at(5000, { input: "guitar" }), 3000)).toBe(3);
    expect(gradeOf(at(10_000, { input: "guitar" }), 3000)).toBe(1);
  });
  it("is due when recall falls under 90 %", () => {
    const m = goods();
    expect(dueAt(m)).toBeLessThan(T0 + CAP_DAYS * DAY);
    expect(recallAt(m, dueAt(m))).toBeCloseTo(0.9, 6);
  });
  it("is due after 30 days at the latest", () => {
    const m = goods(3, 14, 30);
    expect(dueAt(m) - m.last).toBe(30 * DAY);
    expect(recallAt(m, dueAt(m))).toBeGreaterThan(0.9);
  });
  it("tells the 30 days from a faded card", () => {
    const m = goods(3, 14, 30);
    expect([29, 31].map((d) => dueByCap(m, m.last + d * DAY))).toEqual([false, true]);
    expect(dueByCap(goods(), T0 + 40 * DAY)).toBe(false);
  });
  it("a clock set back counts as no time", () => {
    const m = goods(3);
    const { last: _, ...back } = nextMemory(m, 3, m.last - 5000);
    const { last: __, ...same } = nextMemory(m, 3, m.last);
    expect(back).toEqual(same);
  });
  it("never answered has no memory", () => {
    expect(memoryOf(undefined, 3000)).toBeNull();
    expect(memoryOf(stats(), 3000)).toBeNull();
  });
  it("keeps the result until answers, target or guitar scale change", () => {
    const s = stats(at(2500, { input: "guitar" }));
    const first = memoryOf(s, 3000);
    expect(memoryOf(s, 3000)).toBe(first);
    expect(memoryOf(s, 2000)!.s).toBe(2.2395); // now over the target
    memoryOf(s, 3000); // same target as below: only the scale differs then
    setGuitarScale({ name2pos: 3000, guitar: 1000 });
    expect(memoryOf(s, 3000)!.s).toBe(0.1104); // 7500 ms keyboard-equivalent
    expect(memoryOf(stats(...s.attempts, at(500, { ts: T0 + DAY })), 3000)!.last).toBe(T0 + DAY);
  });
});
