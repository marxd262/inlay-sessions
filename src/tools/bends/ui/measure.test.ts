// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CaptureChunk } from "../../../shared/audio/capture";
import type { AudioInput } from "../../../shared/audio/input";
import { note, run, windowFor } from "../../../shared/measure/cases";
import { engine } from "../../../shared/measure/engine";
import { concat } from "../../../shared/measure/test-signals";
import { createFrameAnalyzer, measureFloor, type Frame } from "../../../shared/measure/tracker";
import { openSaved } from "../../../shared/measure/ui/input-ui";
import { defaultShared } from "../../../shell/whole";
import { bendsTool } from "../tool";
import { measureBend, measurePage, notReachedText, OVERSHOOT_MAX_MS, overshootText, stepText } from "./measure";

const fake = vi.hoisted(() => ({ listener: null as null | ((c: unknown) => void), ctx: { currentTime: 0 } }));
vi.mock("../../../shared/audio/hub", () => ({
  openShared: vi.fn(async (): Promise<AudioInput> => ({
    sampleRate: 48000, bufferSize: 2048, channels: 1, requestedChannels: 32, deviceId: "helix", deviceLabel: "Helix",
    filters: {}, baseLatency: null, outputLatency: null,
    ctx: Object.assign(fake.ctx, { sampleRate: 48000, addEventListener() {}, removeEventListener() {} }) as unknown as AudioContext,
    read() {},
    onChunk: (l) => ((fake.listener = l as (c: unknown) => void), () => (fake.listener = null)),
    setChannel() {},
    onEnded() {},
    close() {},
  })),
}));

const SR = 48000;
const WIN = windowFor(SR, "free", 440) / SR; // the page's analysis window
/** One synthetic note at A4 (440 Hz) following cents(t), through the tracker; its held note. */
function held(cents: (t: number) => number, len: number) {
  const s = note({ sr: SR, cents, len });
  const r = run(s.signal, SR, { ...s, windowSamples: windowFor(SR, "free", 440) });
  expect(r.held).toHaveLength(1);
  return r.held[0];
}
/** The fretted note for 120 ms (the start pitch is taken from the first 100 ms), then a bend up over d s to `to` c. */
const PRE_BEND = 0.12;
const up = (to: number, d = 0.15) => (t: number) => (t < PRE_BEND ? 0 : t < PRE_BEND + d ? (to * (t - PRE_BEND)) / d : to);
/** Rise to 220 c (185 c crossed 150 ms into the bend), settle at 200 c within ≈80 ms (a 30 ms spike reads ≈13 c: the free-play window spans the low E), hold to 1.3 s, release over 150 ms, rest at 0 c. */
const T = (0.15 * 220) / 185;
const fullBend = (t: number) => {
  const b = t - PRE_BEND;
  return b < 0 ? 0 : b < T ? (220 * b) / T : t < 1.3 ? 200 + 20 * Math.exp(-(b - T) / 0.08) : t < 1.45 ? 200 - ((t - 1.3) / 0.15) * 200 : 0;
};

afterEach(() => {
  engine.close();
  fake.listener = null;
  fake.ctx.currentTime = 0;
  bendsTool.setLocale!("de", "en");
});

describe("measuring one bend", () => {
  it("a whole-tone bend: the bend phase (time, speed, overshoot) apart from a steady hold, released, landing ±5 c", () => {
    const r = measureBend(held(fullBend, 1.95), 440, 200, WIN)!;
    expect(r.startNote).toBe("A4");
    expect(r.targetCents).toBe(200);
    expect(r.reached).toBe(true);
    expect(r.riseMs!).toBeGreaterThan(130); // from where the pitch leaves the fretted note, not from the pick
    expect(r.riseMs!).toBeLessThan(170);
    expect(r.speedCentsPerSec!).toBeGreaterThan(1100);
    expect(r.speedCentsPerSec!).toBeLessThan(1600);
    expect(r.overshootCents!).toBeGreaterThan(15);
    expect(r.overshootCents!).toBeLessThan(25);
    expect(r.overshootMs!).toBeLessThan(OVERSHOOT_MAX_MS);
    expect(r.overshootTooLong).toBe(false);
    expect(r.holdVibrato).toBe(false);
    expect(r.holdStdCents!).toBeLessThan(3); // the overshoot does not flow into the hold
    expect(r.released).toBe(true);
    expect(Math.abs(r.landingCents!)).toBeLessThanOrEqual(5);
    expect(r.step).toEqual({ semitones: 2, offsetCents: expect.any(Number) });
    expect(Math.abs(r.step.offsetCents)).toBeLessThanOrEqual(5);
  });

  it("an overshoot that lasts too long counts, and still stays out of the hold", () => {
    // up to 240 c, 300 ms there, down to the target, held, released
    const long = (t: number) => (t < PRE_BEND ? 0 : t < PRE_BEND + 0.15 ? (240 * (t - PRE_BEND)) / 0.15 : t < 0.57 ? 240 : t < 0.62 ? 240 - ((t - 0.57) / 0.05) * 40 : t < 1.3 ? 200 : t < 1.45 ? 200 - ((t - 1.3) / 0.15) * 200 : 0);
    const r = measureBend(held(long, 1.95), 440, 200, WIN)!;
    expect(r.reached).toBe(true);
    expect(r.overshootCents!).toBeGreaterThan(35);
    expect(r.overshootCents!).toBeLessThan(45);
    expect(r.overshootMs!).toBeGreaterThan(250);
    expect(r.overshootTooLong).toBe(true);
    expect(overshootText(r)).toMatch(/^\+\d+ c · \d+ ms · zu lang$/);
    expect(r.holdStdCents!).toBeLessThan(3);
    expect(Math.abs(r.step.offsetCents)).toBeLessThanOrEqual(5);
  });

  it("quick bends that only touch the target: always a step, never NaN", () => {
    let reached = 0;
    for (const at of [0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08]) {
      const touch = (t: number) => (t < PRE_BEND ? 0 : t < PRE_BEND + 0.1 ? (200 * (t - PRE_BEND)) / 0.1 : t < PRE_BEND + 0.1 + at ? 200 : t < PRE_BEND + 0.2 + at ? 200 - ((t - PRE_BEND - 0.1 - at) / 0.1) * 200 : 0);
      const r = measureBend(held(touch, 1), 440, 200, WIN)!;
      expect(Number.isFinite(r.step.semitones) && Number.isFinite(r.step.offsetCents), `${at * 1000} ms at the target`).toBe(true);
      if (r.reached) (reached++, expect(r.step.semitones).toBe(2));
    }
    expect(reached).toBeGreaterThan(2); // the window smooths the shortest touches below the target
  });

  it("a bend held sharp without a release: the overshoot lasts as long as the note, not a second more", () => {
    const sharp = (t: number) => (t < PRE_BEND ? 0 : t < PRE_BEND + 0.15 ? (230 * (t - PRE_BEND)) / 0.15 : 230);
    const n = held(sharp, 1);
    const r = measureBend(n, 440, 200, WIN)!;
    const reachToEnd = (n.frames.at(-1)!.t - (n.attackTime + PRE_BEND + 0.15 * (185 / 230))) * 1000;
    expect(r.overshootTooLong).toBe(true);
    expect(r.overshootMs!).toBeLessThan(reachToEnd + 50);
    expect(r.overshootMs!).toBeGreaterThan(reachToEnd - 150);
  });

  it("a fretted note that starts sharp: the bend time still starts where the bend starts, not at the pick", () => {
    const sharpStart = (t: number) => 25 + up(175)(t); // pressed 25 c sharp, bent from there to 200 c
    const r = measureBend(held(sharpStart, 1), 440, 200, WIN)!;
    expect(r.reached).toBe(true);
    expect(r.riseMs!).toBeLessThan(170); // the 120 ms before the bend do not count
  });

  it("released to another note (a semitone up): released, landing where it ended", () => {
    const toHalf = (t: number) => (t < 1.3 ? up(200)(t) : t < 1.4 ? 200 - ((t - 1.3) / 0.1) * 100 : 100);
    const r = measureBend(held(toHalf, 1.9), 440, 200, WIN)!;
    expect(r.reached).toBe(true);
    expect(r.released).toBe(true);
    expect(Math.abs(r.landingCents! - 100)).toBeLessThanOrEqual(5);
    expect(r.holdStdCents!).toBeLessThan(3); // the release stays out of the hold
  });

  it("vibrato on the held bend is recognised as vibrato", () => {
    const vib = (t: number) => (t < 0.4 ? up(200)(t) : t < 1.6 ? 200 - 20 + 20 * Math.cos(2 * Math.PI * 5.5 * (t - 0.4)) : t < 1.75 ? 200 - ((t - 1.6) / 0.15) * 200 : 0);
    const r = measureBend(held(vib, 2.2), 440, 200, WIN)!;
    expect(r.reached).toBe(true);
    expect(r.holdVibrato).toBe(true);
    expect(r.holdStdCents).toBeNull();
  });

  it("a bend straight onto the target has no overshoot; the hold is steady", () => {
    const r = measureBend(held((t) => (t < 1.3 ? up(200)(t) : t < 1.45 ? 200 - ((t - 1.3) / 0.15) * 200 : 0), 1.95), 440, 200, WIN)!;
    expect(r.overshootMs).toBe(0);
    expect(r.overshootTooLong).toBe(false);
    expect(r.holdStdCents!).toBeLessThan(3);
    expect(overshootText(r)).toBe("–");
  });

  it("target 200, held at 165 c: step 1 tone −35 c", () => {
    const r = measureBend(held(up(165), 1), 440, 200)!;
    expect(r.reached).toBe(false);
    expect(r.step.semitones).toBe(2);
    expect(Math.abs(r.step.offsetCents + 35)).toBeLessThanOrEqual(3);
    expect(stepText({ semitones: 2, offsetCents: -35 })).toBe("1 Ton, −35 c");
  });

  it("straight note and short bend: not reached, with the highest point", () => {
    const straight = measureBend(held(() => 0, 1), 440, 200)!;
    expect(straight.reached).toBe(false);
    expect(Math.abs(straight.peakCents)).toBeLessThanOrEqual(3);
    expect(notReachedText(0)).toBe("nicht erreicht · höchster Punkt ±0 c");
    const short = measureBend(held(up(120), 1), 440, 300)!;
    expect(short.reached).toBe(false);
    expect(short.peakCents).toBeGreaterThan(115);
    expect(short.peakCents).toBeLessThan(125);
    expect(short.step.semitones).toBe(1); // the nearest semitone to 120 c (spec), not the target's step
    expect(stepText({ semitones: 1, offsetCents: 20 })).toBe("½ Ton, +20 c");
    expect(stepText({ semitones: 3, offsetCents: 0 })).toBe("1½ Töne, ±0 c");
  });
});

describe("the measuring page", () => {
  const app = (floorRms: number | null = null) => {
    const shared = defaultShared();
    shared.settings.calibration.floorRms = floorRms;
    return { state: bendsTool.data.defaults(), shared, save: vi.fn(() => true) };
  };

  it("choosing the target stores targetCents and saves", () => {
    const a = app();
    const root = document.createElement("div");
    const leave = measurePage(root, a);
    const pick = root.querySelector<HTMLSelectElement>("[data-target]")!;
    expect(pick.value).toBe("200");
    expect([...pick.options].map((o) => o.value)).toEqual(["100", "200", "300", "400"]);
    pick.value = "300";
    pick.dispatchEvent(new Event("change"));
    expect(a.state.targetCents).toBe(300);
    expect(a.save).toHaveBeenCalled();
    leave?.();
  });

  it("not calibrated links to #/gitarre", () => {
    const root = document.createElement("div");
    const leave = measurePage(root, app());
    expect(root.querySelector('a[href="#/gitarre"]')).not.toBeNull();
    leave?.();
  });

  it("a new bend is announced to screen readers; leaving mid-note books no practice and writes nothing", async () => {
    const first = note({ sr: SR, cents: fullBend, len: 1.95 });
    const fr: Frame[] = [];
    createFrameAnalyzer({ sampleRate: SR }).push(first.floorSig, 0, (f) => fr.push(f));
    const a = { ...app(measureFloor(fr)), ping: vi.fn() };
    await openSaved(a);
    const root = document.createElement("div");
    let leave = measurePage(root, a);
    const feed = (sig: Float32Array, from = 0) => {
      for (let i = 0; i < sig.length; i += 512) {
        fake.ctx.currentTime = (from + i) / SR;
        fake.listener!({ frame: from + i, samples: sig.slice(i, i + 512), peaks: Float32Array.of(0.3) } satisfies CaptureChunk);
      }
    };
    feed(first.signal);
    const live = root.querySelector('[aria-live="polite"][data-announce]')!;
    expect(live.textContent).toContain("1 Ton");
    expect(a.ping).toHaveBeenCalledTimes(1);
    // a second note still sounding when the page is left
    feed(note({ sr: SR, cents: up(100), len: 1 }).signal.slice(0, SR), first.signal.length);
    leave();
    expect(a.ping).toHaveBeenCalledTimes(1);
    leave = measurePage(root, a);
    leave();
  });

  it("the input row's messages (device lost, errors) are announced", async () => {
    const root = document.createElement("div");
    const leave = measurePage(root, app(0.001));
    await new Promise((r) => setTimeout(r, 0));
    engine.close(true); // the device went away
    expect(root.querySelector('[data-input] [data-err]')!.getAttribute("aria-live")).toBe("polite");
    leave();
  });

  it("the table shows the newest bend on top and is empty after leaving", async () => {
    const first = note({ sr: SR, cents: fullBend, len: 1.95 }), second = note({ sr: SR, cents: up(100), len: 1 });
    const fr: Frame[] = [];
    createFrameAnalyzer({ sampleRate: SR }).push(first.floorSig, 0, (f) => fr.push(f));
    const a = app(measureFloor(fr));
    await openSaved(a);
    const root = document.createElement("div");
    let leave = measurePage(root, a);
    const sig = concat(first.signal, second.signal);
    for (let i = 0; i < sig.length; i += 512) {
      fake.ctx.currentTime = i / SR;
      fake.listener!({ frame: i, samples: sig.slice(i, i + 512), peaks: Float32Array.of(0.3) } satisfies CaptureChunk);
    }
    const rows = [...root.querySelectorAll("[data-rows] tr")];
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.querySelector("[data-step]")!.textContent)).toEqual([expect.stringMatching(/^½ Ton, /), expect.stringMatching(/^1 Ton, /)]);
    expect(rows.map((r) => r.firstElementChild!.textContent)).toEqual(["A4", "A4"]);
    leave?.();
    expect(engine.state.open).toBe(false); // the page gave the input back
    leave = measurePage(root, a);
    expect(root.querySelectorAll("[data-rows] tr[data-bend]")).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(engine.state.open).toBe(true); // a set-up guitar is taken without a click
    leave?.();
  });

  it("a set-up guitar starts measuring without a click", async () => {
    const a = app(0.001);
    const root = document.createElement("div");
    const leave = measurePage(root, a);
    await new Promise((r) => setTimeout(r, 0));
    expect(engine.state.open).toBe(true);
    expect(root.querySelector("[data-input] [data-open]")).toBeNull();
    leave?.();
  });
});
