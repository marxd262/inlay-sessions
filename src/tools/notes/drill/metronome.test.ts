import { describe, expect, it, vi } from "vitest";
import { Metronome } from "./metronome";

function fakeCtx() {
  const oscs: { start: number; stopped: boolean; freq: number }[] = [];
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator() {
      const o = { start: 0, stopped: false, freq: 0 };
      oscs.push(o);
      return {
        frequency: { set value(v: number) { o.freq = v; } },
        connect: (x: unknown) => x,
        start: (t: number) => { o.start = t; },
        stop: (t?: number) => { if (t === undefined || t <= ctx.currentTime) o.stopped = true; },
      };
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x: unknown) => x };
    },
  };
  return { ctx: ctx as unknown as AudioContext, oscs, raw: ctx };
}

describe("Metronome", () => {
  it("schedules 1.5 s ahead with accents and stops everything", () => {
    vi.useFakeTimers();
    const { ctx, oscs } = fakeCtx();
    const m = new Metronome(ctx);
    const seen: number[] = [];
    m.start(120, (beat) => ({ accent: beat % 4 === 0 }), (beat) => seen.push(beat));
    // 120 BPM = 0.5 s per beat, first beat at +0.1 → 0.1, 0.6, 1.1 (< 1.5)
    expect(oscs.map((o) => o.start)).toEqual([0.1, 0.6, 1.1]);
    expect(oscs[0].freq).toBe(1500);
    expect(oscs[1].freq).toBe(1000);
    m.stop();
    expect(oscs.every((o) => o.stopped)).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(seen).toEqual([]);
    vi.useRealTimers();
  });
  it("resync replaces future beats from a given beat", () => {
    vi.useFakeTimers();
    const { ctx, oscs } = fakeCtx();
    const m = new Metronome(ctx);
    let version = "a";
    const tags: string[] = [];
    m.start(120, (beat) => { tags.push(`${version}${beat}`); return { accent: false }; }, () => {});
    version = "b";
    m.resync(1);
    expect(tags).toEqual(["a0", "a1", "a2", "b1", "b2"]);
    expect(oscs.filter((o) => o.stopped)).toHaveLength(2);
    m.stop();
    vi.useRealTimers();
  });
});

describe("Metronome after a stall", () => {
  it("skips beats whose time has passed instead of playing them in a burst", () => {
    vi.useFakeTimers();
    const { ctx, oscs, raw } = fakeCtx();
    const m = new Metronome(ctx);
    m.start(120, () => ({ accent: false }));
    const before = oscs.length;
    raw.currentTime = 10; // main thread hung for 10 s
    vi.advanceTimersByTime(30);
    const late = oscs.slice(before).filter((o) => o.start < raw.currentTime);
    expect(late).toEqual([]);
    expect(oscs.length).toBeGreaterThan(before);
    m.stop();
    vi.useRealTimers();
  });
});

// What the drill hears and when, pinned before the drill moved onto the shared click engine (src/shared/clicks/engine.ts)
describe("the drill's clicks", () => {
  function recCtx() {
    const clicks: { t: number; hz: number; gain: number; end: number; stop: number; type: string }[] = [];
    const ctx = {
      currentTime: 0,
      destination: {},
      createOscillator() {
        const c = { t: NaN, hz: 0, gain: 0, end: 0, stop: NaN, type: "sine" };
        clicks.push(c);
        return {
          set type(v: string) { c.type = v; },
          frequency: { set value(v: number) { c.hz = v; } },
          connect: (x: unknown) => x,
          start: (t: number) => { c.t = t; },
          stop: (t?: number) => { c.stop = t ?? ctx.currentTime; },
        };
      },
      createGain() {
        const c = clicks[clicks.length - 1];
        return { gain: { setValueAtTime: (v: number) => { c.gain = v; }, exponentialRampToValueAtTime: (v: number, t: number) => { c.end = t; if (v !== 0.001) c.gain = NaN; } }, connect: (x: unknown) => x };
      },
    };
    return { ctx, clicks };
  }
  const ms = (x: number) => Math.round(x * 1000);

  it("a click is a 30 ms sine, 1500 Hz at 0.9 on an accent and 1000 Hz at 0.6 otherwise, fading to 0.001", () => {
    vi.useFakeTimers();
    const { ctx, clicks } = recCtx();
    const m = new Metronome(ctx as unknown as AudioContext);
    m.start(120, (beat) => ({ accent: beat === 0 }));
    expect(clicks.slice(0, 2).map((c) => [ms(c.t), c.hz, c.gain, ms(c.end), ms(c.stop), c.type])).toEqual([[100, 1500, 0.9, 130, 130, "sine"], [600, 1000, 0.6, 630, 630, "sine"]]);
    m.stop();
    vi.useRealTimers();
  });

  it("after a stall the beats keep their numbers: beat n still sounds at its own time", () => {
    vi.useFakeTimers();
    const { ctx, clicks } = recCtx();
    const m = new Metronome(ctx as unknown as AudioContext);
    const planned: [number, number][] = [];
    m.start(120, (beat, when) => (planned.push([beat, ms(when)]), { accent: false }));
    ctx.currentTime = 10.05;
    vi.advanceTimersByTime(30);
    const after = planned.filter(([, t]) => t > 1100);
    expect(after.length).toBeGreaterThan(0);
    for (const [beat, t] of after) expect(t).toBe(100 + beat * 500);
    expect(after.every(([, t]) => t >= 10050)).toBe(true);
    expect(clicks.every((c) => c.t < 1.5 || c.t >= 10.05)).toBe(true);
    m.stop();
    vi.useRealTimers();
  });

  it("a new tempo applies from the first beat not yet heard, which keeps its time", () => {
    vi.useFakeTimers();
    const { ctx } = recCtx();
    const m = new Metronome(ctx as unknown as AudioContext);
    const planned = new Map<number, number>();
    m.start(120, (beat, when) => (planned.set(beat, ms(when)), { accent: false }));
    ctx.currentTime = 0.7; // beats 0 (100 ms) and 1 (600 ms) have sounded
    expect(m.nextUnplayedBeat()).toBe(2);
    m.setBpm(60);
    expect([planned.get(2), planned.get(3)]).toEqual([1100, 2100]);
    m.stop();
    vi.useRealTimers();
  });

  it("the drill hears of a beat when it sounds, not when it is planned", () => {
    vi.useFakeTimers();
    const { ctx } = recCtx();
    const m = new Metronome(ctx as unknown as AudioContext);
    const heard: number[] = [];
    m.start(120, () => ({ accent: false }), (beat) => heard.push(beat));
    vi.advanceTimersByTime(99);
    expect(heard).toEqual([]);
    vi.advanceTimersByTime(2);
    expect(heard).toEqual([0]);
    m.stop();
    vi.useRealTimers();
  });
});
