import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { schedule, voice } from "./engine";

type Call = [string, ...unknown[]];
function fakeCtx() {
  const calls: Call[] = [];
  const param = (name: string) => ({
    value: 0,
    setValueAtTime: (v: number, t: number) => calls.push([`${name}.set`, v, t]),
    exponentialRampToValueAtTime: (v: number, t: number) => calls.push([`${name}.ramp`, v, t]),
  });
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator: () => {
      const osc = { type: "", frequency: param("freq"), connect: (n: unknown) => n, start: (t: number) => calls.push(["start", t]), stop: (t: number) => calls.push(["stop", t]), onended: null };
      return osc;
    },
    createGain: () => ({ gain: param("gain"), connect: (n: unknown) => n }),
  };
  return { ctx: ctx as unknown as AudioContext & { currentTime: number }, calls };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the click engine", () => {
  it("schedules every event due within the next 100 ms, wakes every 25 ms, and nothing after stop", () => {
    const { ctx } = fakeCtx();
    let t = 0.05;
    const seen: [number, boolean][] = [];
    const s = schedule(ctx, () => ({ t: (t += 0.05) - 0.05 }), (e, late) => seen.push([Math.round(e.t * 1000), late]));
    expect(seen.map(([ms]) => ms)).toEqual([50]); // only 0.05 < 0 + 0.1
    ctx.currentTime = 0.1;
    vi.advanceTimersByTime(25);
    expect(seen.map(([ms]) => ms)).toEqual([50, 100, 150]);
    s.stop();
    ctx.currentTime = 1;
    vi.advanceTimersByTime(100);
    expect(seen).toHaveLength(3);
  });

  it("reports an event as late when its time has passed (a stalled thread)", () => {
    const { ctx } = fakeCtx();
    ctx.currentTime = 0.5;
    const seen: boolean[] = [];
    const list = [{ t: 0.2 }, { t: 0.55 }];
    schedule(ctx, () => list.shift() ?? null, (_, late) => seen.push(late)).stop();
    expect(seen).toEqual([true, false]);
  });

  it("a voice: frequency, the metronome's soft attack and decay, start and stop", () => {
    const { ctx, calls } = fakeCtx();
    const osc = voice(ctx, 1, { hz: 1500, gain: 0.8, durSec: 0.05, attackSec: 0.001, stopSec: 0.06, type: "triangle" });
    expect(osc.frequency.value).toBe(1500);
    expect(osc.type).toBe("triangle");
    expect(calls).toEqual([["gain.set", 0.0001, 1], ["gain.ramp", 0.8, 1.001], ["gain.ramp", 0.0001, 1.05], ["start", 1], ["stop", 1.06]]);
  });

  it("a voice without attack: full gain at once, decay over its length (the coaches' click)", () => {
    const { ctx, calls } = fakeCtx();
    voice(ctx, 2, { hz: 1000, gain: 0.35, durSec: 0.03 });
    expect(calls).toEqual([["gain.set", 0.35, 2], ["gain.ramp", 0.001, 2.03], ["start", 2], ["stop", 2.03]]);
  });
});
