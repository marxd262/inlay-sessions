import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Click, fromList, playClicks } from "./clicks";

function fakeCtx() {
  const sounds: { t: number; hz: number; gain: number; end: number }[] = [];
  const stopped: number[] = [];
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator() {
      const s = { t: NaN, hz: 0, gain: 0, end: NaN };
      const osc = {
        type: "sine",
        frequency: { set value(v: number) { s.hz = v; } },
        connect: (n: unknown) => n,
        start: (t: number) => ((s.t = t), sounds.push(s)),
        stop: (t?: number) => (t === undefined ? stopped.push(s.t) : (s.end = t)),
        onended: null,
      };
      return osc;
    },
    createGain() {
      return { gain: { setValueAtTime: (v: number) => void (pendingGain = v), exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n };
    },
  };
  let pendingGain = 0;
  // the gain is set before start(); attach it when the sound starts
  const origOsc = ctx.createOscillator.bind(ctx);
  ctx.createOscillator = () => {
    const o = origOsc();
    const start = o.start;
    o.start = (t: number) => {
      const r = start(t);
      sounds.at(-1)!.gain = pendingGain;
      return r;
    };
    return o;
  };
  return { ctx: ctx as unknown as AudioContext & { currentTime: number }, sounds, stopped };
}

const click = (t: number, kind: "accent" | "beat" | "sub"): Click => ({ t, accent: kind === "accent", countIn: false, sub: kind === "sub", bpm: 120 });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the coaches' clicks", () => {
  it("sound: accent 1500 Hz, beat 1000 Hz, subdivision 750 Hz, 30 ms long, at their gains", () => {
    const { ctx, sounds } = fakeCtx();
    playClicks(ctx, fromList([click(0.01, "accent"), click(0.04, "beat"), click(0.07, "sub")])).stop();
    expect(sounds.map((s) => [s.t, s.hz, s.gain, Math.round((s.end - s.t) * 1000)])).toEqual([[0.01, 1500, 0.5, 30], [0.04, 1000, 0.35, 30], [0.07, 750, 0.18, 30]]);
  });

  it("a click whose time has passed gets no sound, but is still reported", () => {
    const { ctx, sounds } = fakeCtx();
    ctx.currentTime = 0.5;
    const seen: number[] = [];
    playClicks(ctx, fromList([click(0.2, "beat"), click(0.55, "beat")]), (c) => seen.push(c.t)).stop();
    expect(seen).toEqual([0.2, 0.55]);
    expect(sounds.map((s) => s.t)).toEqual([0.55]);
  });

  it("stop ends sounding clicks and schedules nothing more", () => {
    const { ctx, sounds, stopped } = fakeCtx();
    let n = 0;
    const p = playClicks(ctx, () => click(0.01 + n++ * 0.05, "beat"));
    expect(sounds).toHaveLength(2);
    p.stop();
    expect(stopped.map((t) => Math.round(t * 1000))).toEqual([10, 60]);
    ctx.currentTime = 5;
    vi.advanceTimersByTime(100);
    expect(sounds).toHaveLength(2);
  });
});
