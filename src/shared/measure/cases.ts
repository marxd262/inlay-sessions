// The verification cases of the spec ("Verification › Tests"), shared by dsp.test.ts and choose-params.test.ts.
// Each case runs at 44.1 and 48 kHz. Mode "exercise": the window follows the known target note; "free": the
// window covers low E (no target known). Test parameters are test settings, not claims about real guitars.
import { bend, contour, endSlide, vibrato, type Contour, type Vibrato } from "./analysis";
import { midiToHz } from "./notes";
import { P } from "./params";
import { median } from "./stats";
import { bleedMask, measureBleed, measureLatency } from "./timing";
import { createFrameAnalyzer, createTracker, measureFloor, windowSamplesFor, type Frame, type Note } from "./tracker";
import * as S from "./test-signals";

export const RATES = [44100, 48000];
export type Mode = "exercise" | "free";
const TOL_T = 0.02; // ±20 ms (test 5 of the original spec)
const TOL_C = 5; // ±5 c (test 2 of the original spec)
const PRE = 0.3, POST = 0.3;

/** Window for a note: exercise mode knows the target, so the lowest expected pitch is one semitone under it. */
export const windowFor = (sr: number, mode: Mode, f0: number) => windowSamplesFor(sr, mode === "free" ? P.minHz.value : f0 * 2 ** (-1 / 12));

/** Floor from 2 s of the background alone (as Setup does), then the signal through the tracker in 512-sample chunks. */
export function run(sig: Float32Array, sr: number, o: { floorSig?: Float32Array; isMasked?: (t: number) => boolean; windowSamples?: number; chunk?: number } = {}) {
  let floorRms = P.floorMinRms.value;
  if (o.floorSig) {
    const fr: Frame[] = [];
    createFrameAnalyzer({ sampleRate: sr, windowSamples: o.windowSamples }).push(o.floorSig, 0, (f) => fr.push(f));
    floorRms = measureFloor(fr);
  }
  const tr = createTracker({ sampleRate: sr, floorRms, isMasked: o.isMasked, windowSamples: o.windowSamples });
  const frames: Frame[] = [], notes: Note[] = [];
  const chunk = o.chunk ?? 512;
  for (let i = 0; i < sig.length; i += chunk) {
    const r = tr.push(sig.subarray(i, i + chunk), i);
    frames.push(...r.frames);
    notes.push(...r.notes);
  }
  const last = tr.flush();
  if (last) notes.push(last);
  return { frames, notes, held: notes.filter((n) => n.held), thr: tr.segmenter.threshold, windowSec: tr.windowSamples / sr };
}

type NoteOpts = { sr: number; synth?: string; f0?: number; cents: (t: number) => number; len?: number; noiseDb?: number; fundDb?: number; clicks?: { times: number[]; amp: number } };
/** One note of `len` s with background before and after, plus 2 s of the same background for the floor. */
export function note({ sr, synth = "saw", f0 = 440, cents, len = 2, noiseDb = -40, fundDb = 0, clicks }: NoteOpts) {
  const gen = synth === "ks" ? S.ks : S.saw;
  let x = gen({ sr, dur: PRE + len + POST, f0, cents, start: PRE, len, fundDb });
  if (clicks) x = S.addClicks(x, sr, clicks.times, clicks.amp);
  const active = x.subarray(Math.round(PRE * sr), Math.round((PRE + len) * sr));
  const { signal, noiseRms } = S.addNoise(x, noiseDb, 11, S.rms(active));
  return { signal, floorSig: S.noise(sr, 2, noiseRms, 111), start: PRE, len };
}

const within = (x: number | undefined, want: number, tol: number) => x !== undefined && Number.isFinite(x) && Math.abs(x - want) <= tol;
const f1 = (x?: number) => (x !== undefined && Number.isFinite(x) ? x.toFixed(1) : String(x));
const f3 = (x?: number) => (x !== undefined && Number.isFinite(x) ? x.toFixed(3) : String(x));

type Ctx = { sr: number; synth: string; noiseDb: number; mode: Mode };
export type Result = { pass: boolean; info: string; vib?: Vibrato };
export type Case = { id: string; synths: string[]; noises: number[]; modes: Mode[]; run(c: Ctx): Result };

/** The single held note's vibrato against refHz. */
function single(sig: ReturnType<typeof note>, c: Ctx, f0: number, extra: { isMasked?: (t: number) => boolean } = {}) {
  const ws = windowFor(c.sr, c.mode, f0);
  const r = run(sig.signal, c.sr, { ...sig, ...extra, windowSamples: ws });
  if (r.held.length !== 1) return { err: `held notes: ${r.held.length}` } as const;
  const n = r.held[0], ct: Contour = contour(n, f0);
  return { n, ct, r, m: vibrato(ct, { attackTime: n.attackTime, windowSec: ws / c.sr }) };
}

function vibCase(id: string, rate: number, width: number, o: { trough?: number; synths?: string[]; expect?: string } = {}): Case {
  return {
    id, synths: o.synths ?? ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, synth: c.synth, cents: S.vib(rate, width, o.trough ?? 0), len: 2.5, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const m = v.m;
      if (m.status !== "ok") return { pass: false, info: `vibrato ${m.status}` };
      const pass = within(m.rateHz, rate, 0.2) && within(m.widthCents, width, TOL_C) && m.centerMode === (o.expect ?? "above");
      return { pass, vib: m, info: `rate ${f3(m.rateHz)} Hz, width ${f1(m.widthCents)} c, ${m.centerMode}, trough ${f1(m.troughOffsetCents)}, peak ${f1(m.peakOffsetCents)}` };
    },
  };
}

const LOW_E = midiToHz(40);

export const cases: Case[] = [
  {
    id: "1 steady A4", synths: ["saw", "ks"], noises: [-40, -20], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, synth: c.synth, cents: () => 0, len: 1.5, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const med = median(v.ct.c);
      return { pass: within(med, 0, 2) && v.m.status === "none", info: `median ${f3(med)} c, vibrato ${v.m.status}` };
    },
  },
  vibCase("2 vibrato 5 Hz / 50 c", 5, 50, { synths: ["saw", "ks"] }),
  vibCase("3a vibrato 3 Hz / 100 c", 3, 100),
  vibCase("3b vibrato 7 Hz / 20 c", 7, 20),
  vibCase("3c vibrato 8 Hz / 40 c", 8, 40),
  {
    id: "4 symmetric ±15 c", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, cents: S.vib(5, 30, -15), noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const m = v.m;
      return { pass: m.status === "ok" && m.centerMode === "around", info: m.status === "ok" ? `${m.centerMode}, center ${f1(m.centerCents)}` : m.status };
    },
  },
  {
    // bends are graded in exercise mode only (the exercise names the bend)
    id: "5 whole-step bend", synths: ["saw"], noises: [-40], modes: ["exercise"],
    run(c) {
      const cents = (t: number) => (t < 0.25 ? (220 * t) / 0.25 : 200 + 20 * Math.exp(-(t - 0.25) / 0.03));
      const s = note({ sr: c.sr, cents, len: 1.25, noiseDb: c.noiseDb });
      const r = run(s.signal, c.sr, { ...s, windowSamples: windowFor(c.sr, c.mode, 440) });
      if (r.held.length !== 1) return { pass: false, info: `held notes: ${r.held.length}` };
      const n = r.held[0], b = bend(contour(n, 440), { attackTime: n.attackTime, bendCents: 200 });
      const want = (185 / 220) * 250; // analytic first crossing of +185 c: 210.2 ms
      return {
        pass: within(b.reachMs, want, TOL_T * 1000) && within(b.overshootCents, 20, TOL_C),
        info: `reach ${f1(b.reachMs)} ms (want ${f1(want)}), overshoot ${f1(b.overshootCents)} c, attack error ${f1((n.attackTime - s.start) * 1000)} ms`,
      };
    },
  },
  {
    id: "6 A2 vibrato, weak fundamental", synths: ["saw"], noises: [-40, -20], modes: ["exercise", "free"],
    run(c) {
      const s = note({ sr: c.sr, f0: 110, cents: S.vib(4, 60), len: 2.5, noiseDb: c.noiseDb, fundDb: -12 });
      const v = single(s, c, 110);
      if ("err" in v) return { pass: false, info: v.err! };
      const want = S.vib(4, 60);
      const maxErr = Math.max(...v.ct.t.map((t, i) => Math.abs(v.ct.c[i] - want(t - s.start))));
      const folded = v.n.frames.filter((f) => f.v && f.hzF !== f.hz).length;
      const m = v.m;
      if (m.status !== "ok") return { pass: false, info: `vibrato ${m.status}` };
      const pass = maxErr < 100 && within(m.rateHz, 4, 0.2) && within(m.widthCents, 60, TOL_C);
      return { pass, info: `rate ${f3(m.rateHz)}, width ${f1(m.widthCents)}, max contour error ${f1(maxErr)} c, folded ${folded}` };
    },
  },
  {
    id: "7a irregular periods (CV 0.30)", synths: ["saw"], noises: [-40], modes: ["exercise"],
    run(c) {
      const periods = Array.from({ length: 14 }, (_, i) => (i % 2 ? 1.3 : 0.7) * 0.2);
      const v = single(note({ sr: c.sr, cents: S.vibCycles(periods, 50), len: 2.6, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      return v.m.status === "ok" ? { pass: v.m.periodCV > 0.2, info: `periodCV ${f3(v.m.periodCV)}` } : { pass: false, info: v.m.status };
    },
  },
  {
    id: "7b regular control", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, cents: S.vib(5, 50), len: 2.5, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      return v.m.status === "ok" ? { pass: v.m.periodCV < 0.05, info: `periodCV ${f3(v.m.periodCV)}` } : { pass: false, info: v.m.status };
    },
  },
  ...([
    ["8a silence", (sr: number) => new Float32Array(sr * 5)],
    ["8b white noise", (sr: number) => S.noise(sr, 5, 0.01)],
    ["8c 50 Hz hum", (sr: number) => S.hum(sr, 5, 50, 0.01)],
    ["8d 60 Hz hum", (sr: number) => S.hum(sr, 5, 60, 0.01)],
  ] as const).map(([id, gen]): Case => ({
    id, synths: ["-"], noises: [0], modes: ["free"],
    run(c) {
      const x = gen(c.sr);
      const r = run(x.subarray(2 * c.sr), c.sr, { floorSig: x.subarray(0, 2 * c.sr) });
      return { pass: r.notes.length === 0, info: `notes ${r.notes.length}` };
    },
  })),
  {
    id: "9 steady low E", synths: ["saw", "ks"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, synth: c.synth, f0: LOW_E, cents: () => 0, len: 1.5, noiseDb: c.noiseDb }), c, LOW_E);
      if ("err" in v) return { pass: false, info: v.err! };
      const med = median(v.ct.c);
      return { pass: within(med, 0, 2), info: `median ${f3(med)} c` };
    },
  },
  vibCase("10 below (troughs −50 c)", 5, 50, { trough: -50, expect: "below" }),
  {
    id: "11 offset (troughs +25 c)", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, cents: S.vib(5, 50, 25), len: 2.5, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const m = v.m;
      return m.status === "ok" ? { pass: m.centerMode === "offset" && within(m.troughOffsetCents, 25, TOL_C), info: `${m.centerMode}, trough ${f1(m.troughOffsetCents)}` } : { pass: false, info: m.status };
    },
  },
  {
    id: "12 drifting centre", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const base = S.vib(5, 50);
      const v = single(note({ sr: c.sr, cents: (t) => base(t) + (30 * t) / 2.5, len: 2.5, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const m = v.m;
      return m.status === "ok" ? { pass: m.centerMode === "drifting", info: `${m.centerMode}, drift ${f1(m.centerDriftCents)}` } : { pass: false, info: m.status };
    },
  },
  {
    id: "13 delayed onset", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const base = S.vib(5, 50);
      const s = note({ sr: c.sr, cents: (t) => (t < 1 ? 0 : base(t - 1)), len: 2.5, noiseDb: c.noiseDb });
      const v = single(s, c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      if (v.m.status !== "ok") return { pass: false, info: v.m.status };
      // onsetMs is measured from the detected attack; the analytic onset is 1.000 s after the true note start
      const got = v.n.attackTime + v.m.onsetMs! / 1000 - s.start;
      return { pass: within(got, 1, TOL_T), info: `onset ${f3(got)} s after the note start (want 1.000), onsetMs ${f1(v.m.onsetMs)}` };
    },
  },
  ...([
    ["14a end slide, straight note", () => 0, true, 1.5],
    ["14b no end slide, straight note", () => 0, false, 1.5],
    ["14c end slide, vibrato note", S.vib(5, 50), true, 2.0],
    ["14d no end slide, vibrato note", S.vib(5, 50), false, 2.0],
  ] as const).map(([id, base, slide, len]): Case => ({
    id, synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      // 50 c downward slide over the last 60 ms; the vibrato note ends on a trough, so the slide leaves the band
      const cents = (t: number) => base(t) - (slide && t > len - 0.06 ? (50 * (t - (len - 0.06))) / 0.06 : 0);
      const v = single(note({ sr: c.sr, cents, len, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      const e = endSlide(v.ct, v.n.endTime, v.m.status === "ok" ? 1 / v.m.rateHz : undefined);
      return { pass: e.flagged === slide, info: `slide ${f1(e.slideCents)} c, flagged ${e.flagged}` };
    },
  })),
  {
    id: "15 bend and release", synths: ["saw"], noises: [-40], modes: ["exercise"],
    run(c) {
      // rise 0 → 200 c in 200 ms, hold 1 s, fall to 0 over 150 ms, hold 0.5 s
      const cents = (t: number) => (t < 0.2 ? 1000 * t : t < 1.2 ? 200 : t < 1.35 ? 200 - ((t - 1.2) / 0.15) * 200 : 0);
      const s = note({ sr: c.sr, cents, len: 1.85, noiseDb: c.noiseDb });
      const r = run(s.signal, c.sr, { ...s, windowSamples: windowFor(c.sr, c.mode, 440) });
      if (r.held.length !== 1) return { pass: false, info: `held notes: ${r.held.length}` };
      const n = r.held[0], b = bend(contour(n, 440), { attackTime: n.attackTime, bendCents: 200 });
      const want = s.start + 1.2 + (185 / 200) * 0.15; // analytic first time within +15 c of the fretted pitch
      return {
        pass: within(b.landingTime, want, TOL_T) && within(b.landingCents, 0, TOL_C),
        info: `landing ${f3((b.landingTime ?? NaN) - s.start)} s (want ${f3(want - s.start)}), pitch ${f1(b.landingCents)} c`,
      };
    },
  },
  {
    id: "16 too few cycles", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const v = single(note({ sr: c.sr, cents: S.vib(5, 50), len: 0.6, noiseDb: c.noiseDb }), c, 440);
      if ("err" in v) return { pass: false, info: v.err! };
      return { pass: v.m.status === "few" && !("rateHz" in v.m), info: `${v.m.status} (${v.m.cycles})` };
    },
  },
  {
    id: "17 two notes, 100 ms apart", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const sr = c.sr, a = S.saw({ sr, dur: 1, f0: 440 }), b = S.saw({ sr, dur: 1, f0: 440 });
      const z = (s: number) => new Float32Array(Math.round(s * sr));
      const { signal, noiseRms } = S.addNoise(S.concat(z(0.3), a, z(0.1), b, z(0.3)), c.noiseDb, 11, S.rms(a));
      const r = run(signal, sr, { floorSig: S.noise(sr, 2, noiseRms, 111), windowSamples: windowFor(sr, c.mode, 440) });
      const want = [[0.3, 1.3], [1.4, 2.4]];
      if (r.notes.length !== 2) return { pass: false, info: `notes ${r.notes.length}` };
      const errs = r.notes.flatMap((n, i) => [n.attackTime - want[i][0], n.endTime - want[i][1]]);
      return { pass: errs.every((e) => Math.abs(e) <= TOL_T), info: `boundary errors ${errs.map((e) => (e * 1000).toFixed(1)).join(", ")} ms` };
    },
  },
  {
    id: "18 click bleed, mic masking", synths: ["saw"], noises: [-40], modes: ["exercise", "free"],
    run(c) {
      const sr = c.sr, delay = 0.025; // the bleed reaches the input 25 ms after the scheduled click
      const ws = windowFor(sr, c.mode, 440);
      const bgLevel = 0.3 * 0.55 * 10 ** (c.noiseDb / 20);
      // Setup: 4 clicks with the strings muted
      const setupClicks = [0.5, 1.0, 1.5, 2.0];
      const setup = run(S.addClicks(S.noise(sr, 2.6, bgLevel, 77), sr, setupClicks.map((t) => t + delay), 0.15), sr, { floorSig: S.noise(sr, 2, bgLevel, 78), windowSamples: ws });
      const bleed = measureBleed(setup.frames, setupClicks, setup.thr);
      // test 2's vibrato with clicks every 0.5 s mixed in
      const times = [0.25, 0.75, 1.25, 1.75, 2.25, 2.75];
      const s = note({ sr, cents: S.vib(5, 50), len: 2.5, noiseDb: c.noiseDb, clicks: { times: times.map((t) => t + delay), amp: 0.15 } });
      const v = single(s, c, 440, { isMasked: bleedMask(times, bleed, ws / sr) });
      if ("err" in v) return { pass: false, info: v.err! };
      const m = v.m;
      if (m.status !== "ok") return { pass: false, info: m.status };
      const pass = !!bleed && within(m.rateHz, 5, 0.2) && within(m.widthCents, 50, TOL_C) && m.centerMode === "above";
      const b = bleed ? `${(bleed.startSec * 1000).toFixed(0)}–${(bleed.endSec * 1000).toFixed(0)} ms` : "none";
      return { pass, info: `bleed ${b}, masked ${(v.n.maskedShare * 100).toFixed(0)} %, rate ${f3(m.rateHz)}, width ${f1(m.widthCents)}, ${m.centerMode}` };
    },
  },
  {
    id: "x delay measurement", synths: ["ks"], noises: [-40], modes: ["free"],
    run(c) {
      // 8 muted plucks (short, heavily damped KS) 35 ms after each click at 60 BPM
      const sr = c.sr, clicks = Array.from({ length: 8 }, (_, i) => 0.5 + i);
      const x = new Float32Array(9 * sr);
      clicks.forEach((ct, i) => x.set(S.ks({ sr, dur: 0.15, f0: 110, g: 0.97, seed: 20 + i }), Math.round((ct + 0.035) * sr)));
      const { signal, noiseRms } = S.addNoise(x, c.noiseDb, 12, 0.05);
      const r = run(signal, sr, { floorSig: S.noise(sr, 2, noiseRms, 13) });
      const L = measureLatency(r.frames, clicks, r.thr);
      return { pass: L.found === 8 && within(L.latencySec ?? NaN, 0.035, 0.01), info: `latency ${((L.latencySec ?? NaN) * 1000).toFixed(1)} ms from ${L.found} plucks` };
    },
  },
];

export type Row = { id: string; sr: number; synth: string; noiseDb: number; mode: Mode } & Result;
export function runAll(filter: (c: Case) => boolean = () => true): Row[] {
  const out: Row[] = [];
  for (const c of cases.filter(filter))
    for (const sr of RATES) for (const synth of c.synths) for (const noiseDb of c.noises) for (const mode of c.modes) {
      let res: Result;
      try {
        res = c.run({ sr, synth, noiseDb, mode });
      } catch (e) {
        res = { pass: false, info: "threw: " + ((e as Error).stack ?? e) };
      }
      out.push({ id: c.id, sr, synth, noiseDb, mode, ...res });
    }
  return out;
}
export const fmtRow = (r: Row) => `${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(32)} ${r.sr} ${r.synth.padEnd(3)} ${String(r.noiseDb).padStart(3)} dB ${r.mode.padEnd(8)} ${r.info}`;
