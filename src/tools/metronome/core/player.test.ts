import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultState, type MetronomeState, type Mode } from "../data";
import { type BeatView, createPlayer } from "./player";

function fakeCtx() {
  const clicks: { t: number; hz: number; gain: number; type: string; stops: number[] }[] = [];
  const ctx = {
    currentTime: 0,
    state: "running",
    destination: {},
    resume: vi.fn(async () => {}),
    createOscillator() {
      const c = { t: NaN, hz: 0, gain: 0, type: "", stops: [] as number[] };
      return {
        set type(v: string) { c.type = v; },
        frequency: { set value(v: number) { c.hz = v; } },
        connect: (n: unknown) => n,
        start: (t: number) => ((c.t = t), (c.gain = lastGain), clicks.push(c)),
        stop: (t?: number) => c.stops.push(t ?? ctx.currentTime),
      };
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime: (v: number) => void (rampTargets.push(v), (lastGain = rampTargets.length % 2 ? v : lastGain)) }, connect: (n: unknown) => n };
    },
  };
  let lastGain = 0;
  const rampTargets: number[] = [];
  return { ctx: ctx as unknown as AudioContext & { currentTime: number; state: string }, clicks };
}

/** Lets audio time and timers run together for `sec`. */
function run(ctx: { currentTime: number }, sec: number) {
  for (let t = 0; t < sec; t += 0.005) {
    ctx.currentTime += 0.005;
    vi.advanceTimersByTime(5);
  }
}
const ms = (x: number) => Math.round(x * 1000);

function setup(patch: (s: MetronomeState) => void, mode: Mode = "metronom") {
  const s = defaultState();
  patch(s);
  const { ctx, clicks } = fakeCtx();
  const beats: BeatView[] = [];
  const player = createPlayer({ ctx: () => ctx, state: () => s, mode, onBeat: (b) => beats.push(b) });
  return { s, ctx, clicks, beats, player };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("playing the metronome", () => {
  it("one click per sounding slot, at its level's gain and the sound's pitch; muted slots stay silent", () => {
    const { ctx, clicks, player } = setup((s) => {
      s.volume = 80;
      s.pattern = { beats: 2, division: 2, preset: "custom", levels: [3, 0, 2, 1] };
    });
    expect(player.start()).toBe(true);
    run(ctx, 1);
    player.stop();
    // 120 BPM: a beat every 0.5 s, a slot every 0.25 s, from 0.05 s on
    expect(clicks.slice(0, 3).map((c) => [ms(c.t), c.hz, Math.round(c.gain * 100) / 100])).toEqual([[50, 1500, 0.8], [550, 1000, 0.56], [800, 1000, 0.32]]);
  });

  it("the sounds: beep and wood block (a triangle) at their pitches", () => {
    const { ctx, clicks, player } = setup((s) => (s.sound = "wood"));
    player.start();
    run(ctx, 0.6);
    player.stop();
    expect(clicks.map((c) => [c.hz, c.type])).toEqual([[900, "triangle"], [500, "triangle"]]);
  });

  it("count-in: plain clicks with a countdown, then the bar starts on its first beat", () => {
    const { ctx, clicks, beats, player } = setup((s) => (s.countInBeats = 2));
    player.start();
    run(ctx, 1.6);
    player.stop();
    expect(clicks.slice(0, 3).map((c) => [ms(c.t), c.hz])).toEqual([[50, 1000], [550, 1000], [1050, 1500]]);
    expect(beats.slice(0, 3).map((b) => [b.kind, b.countIn ?? null, b.dot, b.accent])).toEqual([["countin", 2, 0, false], ["countin", 1, 1, false], ["beat", null, 0, true]]);
  });

  it("ramp: the tempo steps after every step of bars and holds at the target", () => {
    const { ctx, clicks, beats, player } = setup((s) => {
      s.pattern = { beats: 2, division: 1, preset: "custom", levels: [3, 2] };
      s.ramp = { startBpm: 100, stopBpm: 102, scaleMode: "fixed", scaleAmount: 1, stepBars: 1 };
    }, "ramp");
    player.start();
    run(ctx, 4);
    player.stop();
    const gaps = clicks.slice(0, 7).map((c, i, a) => (i ? ms(c.t - a[i - 1].t) : 0)).slice(1);
    expect(gaps).toEqual([600, 600, 594, 594, 588, 588]); // 100, 100, 101, 101, 102, 102 BPM
    expect(beats.at(-1)!.ramp).toEqual({ currentBpm: 102, direction: null });
  });

  it("practice: slow, break, fast, break; the break neither plays the pattern nor moves the bar", () => {
    const { ctx, clicks, beats, player } = setup((s) => {
      s.pattern = { beats: 2, division: 2, preset: "custom", levels: [3, 1, 2, 1] };
      s.practice = { baseBpm: 120, deltaPercent: 50, barsPerPhase: 1, breakBeats: 1 };
    }, "practice");
    player.start();
    run(ctx, 4.2);
    player.stop();
    // slow 60 BPM (1 s per beat), the break at slow tempo, fast 120 BPM
    // slow: beats at 50, 1050 with their half-beat slots; the break: one plain click at 2050; fast: 3050 … every 250 ms
    expect(clicks.map((c) => ms(c.t))).toEqual([50, 550, 1050, 1550, 2050, 3050, 3300, 3550, 3800, 4050]);
    expect(beats.slice(0, 5).map((b) => [b.practiceSegment, b.dot, b.dots, b.accent])).toEqual([[0, 0, 2, true], [0, 1, 2, false], [1, 0, 1, false], [2, 0, 2, true], [2, 1, 2, false]]);
    expect(clicks.filter((c) => ms(c.t) > 2050 && ms(c.t) < 3050)).toEqual([]); // the break: one plain click, nothing between
  });

  it("stop: no click and no beat report afterwards", () => {
    const { ctx, clicks, beats, player } = setup(() => {});
    player.start();
    run(ctx, 0.3);
    player.stop();
    const n = clicks.length, b = beats.length;
    run(ctx, 2);
    expect(clicks.length).toBe(n);
    expect(beats.length).toBe(b);
    expect(player.playing()).toBe(false);
  });

  it("stop silences the clicks already scheduled (slow sixteenths schedule a whole beat ahead)", () => {
    const { ctx, clicks, player } = setup((s) => {
      s.metronome.bpm = 40;
      s.pattern = { beats: 1, division: 4, preset: "custom", levels: [3, 2, 2, 2] };
    });
    player.start();
    run(ctx, 0.1);
    const now = ctx.currentTime;
    player.stop();
    const ahead = clicks.filter((c) => c.t > now);
    expect(ahead.length).toBeGreaterThan(0);
    for (const c of ahead) expect(Math.min(...c.stops)).toBeLessThanOrEqual(now);
  });

  it("after a stall of the page, the beats it missed are skipped, not played all at once; it goes on in time", () => {
    const { ctx, clicks, beats, player } = setup(() => {}); // 120 BPM quarters: 50, 550, 1050 …
    player.start();
    run(ctx, 0.3);
    ctx.currentTime += 2; // the main thread hung: no timer ran for 2 s
    const resumedAt = ctx.currentTime, before = clicks.length, beatsBefore = beats.length;
    run(ctx, 1);
    player.stop();
    const after = clicks.slice(before).map((c) => ms(c.t));
    expect(after.every((t) => t >= ms(resumedAt))).toBe(true);
    expect(after).toEqual([2550, 3050]); // the grid keeps its place
    expect(beats.length - beatsBefore).toBe(2);
  });

  it("knows which slot sounds now (the grid's playhead); none before the first and after stop", () => {
    const { ctx, player } = setup((s) => (s.pattern = { beats: 2, division: 2, preset: "custom", levels: [3, 1, 2, 1] }));
    player.start();
    expect(player.slotAt(0)).toBe(-1);
    run(ctx, 0.3);
    expect(player.slotAt(0.31)).toBe(1);
    player.stop();
    expect(player.slotAt(0.31)).toBe(-1);
  });

  it("without audio it does not start", () => {
    const s = defaultState();
    const p = createPlayer({ ctx: () => null, state: () => s, mode: "metronom", onBeat: () => {} });
    expect(p.start()).toBe(false);
    expect(p.playing()).toBe(false);
  });
});
