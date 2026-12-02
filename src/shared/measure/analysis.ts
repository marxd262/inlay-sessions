// Per-note analysis on the cents contour: vibrato, straight portions, end slide, bends. Pure functions.
import { P, SUBDIVISIONS } from "./params";
import { cv, linfit, mean, median, median3, std } from "./stats";
import { centsOf, hzToMidi, midiToHz } from "./notes";
import type { Note } from "./tracker";

export type Contour = { t: number[]; c: number[]; raw: number[] };

/** Cents relative to refHz; masked, dropped and unvoiced frames bridged linearly; then median-3 (spec). */
export function contour(note: Note, refHz: number, from = -Infinity, to = Infinity): Contour {
  const fs = note.frames.filter((f) => f.t >= from && f.t < to);
  const t = fs.map((f) => f.t);
  const raw = fs.map((f) => (f.v && !f.masked && !f.dropped && f.hzF! > 0 ? centsOf(f.hzF!, refHz) : NaN));
  const valid = raw.map((c, i) => (Number.isNaN(c) ? -1 : i)).filter((i) => i >= 0);
  if (!valid.length) return { t: [], c: [], raw: [] };
  let k = 0;
  for (let i = 0; i < raw.length; i++) {
    if (!Number.isNaN(raw[i])) continue;
    while (k < valid.length - 1 && valid[k + 1] < i) k++;
    const a = valid[k], b = valid[k + 1];
    if (a > i || b === undefined) raw[i] = raw[a];
    else raw[i] = raw[a] + ((raw[b] - raw[a]) * (t[i] - t[a])) / (t[b] - t[a]);
  }
  return { t, c: median3(raw), raw };
}

export type Extremum = { i: number; t: number; c: number; type: "peak" | "trough" };

/**
 * Alternating peaks and troughs on c, each confirmed by a reversal of 5 c (spec). Position and value are refined
 * with a parabola through the unsmoothed neighbours (`raw`): median-3 flattens tops into two equal values, which
 * biased the period by up to half a hop (README › Decisions).
 */
export function findExtrema(t: number[], c: number[], raw: number[] = c, rev = P.reversalCents.value): Extremum[] {
  const ex: Extremum[] = [], n = c.length;
  if (n < 3) return ex;
  const add = (i: number, type: Extremum["type"]) => {
    // the raw maximum (or minimum) next to the smoothed one
    let j = i;
    for (const k of [i - 1, i + 1]) if (k > 0 && k < n - 1 && (type === "peak" ? raw[k] > raw[j] : raw[k] < raw[j])) j = k;
    let tt = t[j], cc = c[i];
    if (j > 0 && j < n - 1) {
      const a = raw[j - 1], b = raw[j], d = raw[j + 1], den = a - 2 * b + d;
      if (den !== 0) {
        const off = Math.max(-0.5, Math.min(0.5, (0.5 * (a - d)) / den));
        tt = t[j] + off * (t[j + 1] - t[j - 1]) / 2;
        cc = b - 0.25 * (a - d) * off;
      }
    }
    ex.push({ i, t: tt, c: cc, type });
  };
  let mode = 0, hi = 0, lo = 0;
  for (let i = 1; i < n; i++) {
    if (mode >= 0 && c[i] > c[hi]) hi = i;
    if (mode <= 0 && c[i] < c[lo]) lo = i;
    if (mode >= 0 && c[i] <= c[hi] - rev) {
      add(hi, "peak");
      mode = -1;
      lo = i;
    } else if (mode <= 0 && c[i] >= c[lo] + rev) {
      add(lo, "trough");
      mode = 1;
      hi = i;
    }
  }
  return ex;
}

export const nearestSubdivision = (ppb: number) =>
  SUBDIVISIONS.value.reduce((best, s) => (Math.abs(s - ppb) < Math.abs(best - ppb) ? s : best));

export type CenterMode = "drifting" | "above" | "below" | "around" | "offset";

export function centerModeOf(m: { centerDriftCents: number; troughOffsetCents: number; peakOffsetCents: number; centerCents: number }, tol: number): CenterMode {
  if (m.centerDriftCents > P.driftCents.value) return "drifting";
  if (Math.abs(m.troughOffsetCents) <= tol && m.peakOffsetCents > tol) return "above";
  if (Math.abs(m.peakOffsetCents) <= tol && m.troughOffsetCents < -tol) return "below";
  if (Math.abs(m.centerCents) <= tol && m.troughOffsetCents < 0 && m.peakOffsetCents > 0) return "around";
  return "offset";
}

export type VibratoOk = {
  status: "ok";
  cycles: number;
  extrema: Extremum[];
  rateHz: number;
  /** Window transfer the widths were divided by (1 = uncorrected). */
  transfer: number;
  widthCents: number;
  widthStartCents: number;
  widthEndCents: number;
  halfCycles: { t: number; w: number }[];
  periodCV: number;
  widthCV: number;
  troughOffsetCents: number;
  peakOffsetCents: number;
  centerCents: number;
  centerDriftCents: number;
  centerMode: CenterMode;
  pulsesPerBeat?: number;
  subdivision?: number;
  onsetTime?: number;
  onsetMs?: number;
};
export type Vibrato = VibratoOk | { status: "none" | "few"; cycles: number; extrema: Extremum[] };

/** Vibrato metrics. c: cents relative to the reference. opts.tol: centerMode tolerance. */
/**
 * The detector averages pitch over its window, which scales a vibrato of rate f by H = sin(πfW)/(πfW) (rectangular
 * average; verified against the measured transfer, README › Window). With opts.windowSec, widths and the
 * extremum offsets from the centre are divided by H.
 */
export const windowTransfer = (rateHz: number, windowSec: number) => {
  const x = Math.PI * rateHz * windowSec;
  return x === 0 ? 1 : Math.sin(x) / x;
};

export function vibrato(ct: Contour, opts: { tol?: number; bpm?: number; attackTime?: number; windowSec?: number } = {}): Vibrato {
  const ex = findExtrema(ct.t, ct.c, ct.raw);
  const cycles = Math.floor((ex.length - 1) / 2);
  if (cycles < 1) return { status: "none", cycles: 0, extrema: ex };
  if (cycles < P.minCycles.value) return { status: "few", cycles, extrema: ex };
  const pp: number[] = [], tt: number[] = [];
  for (let i = 0; i + 2 < ex.length; i++) (ex[i].type === "peak" ? pp : tt).push(ex[i + 2].t - ex[i].t);
  const periods = [...pp, ...tt];
  const rateHz = 1 / median(periods);
  const H = opts.windowSec ? windowTransfer(rateHz, opts.windowSec) : 1;
  const halves = ex.slice(1).map((e, i) => ({ t: (ex[i].t + e.t) / 2, w: Math.abs(e.c - ex[i].c) / H, mid: (ex[i].c + e.c) / 2, end: e }));
  const widths = halves.map((h) => h.w), mids = halves.map((h) => h.mid);
  const center = median(mids), un = (x: number) => center + (x - center) / H;
  const fit = linfit(halves.map((h) => h.t), widths);
  // drift: only points where the 3-point median is defined; the end points are unfiltered and a bend's rise or
  // release leaves a half-cycle there
  const midsSm = mids.length >= 3 ? median3(mids).slice(1, -1) : mids;
  const base = {
    troughOffsetCents: un(median(ex.filter((e) => e.type === "trough").map((e) => e.c))),
    peakOffsetCents: un(median(ex.filter((e) => e.type === "peak").map((e) => e.c))),
    centerCents: center,
    centerDriftCents: Math.max(...midsSm) - Math.min(...midsSm),
  };
  const m: VibratoOk = {
    status: "ok",
    cycles,
    extrema: ex,
    rateHz,
    transfer: H,
    widthCents: median(widths),
    widthStartCents: fit.at(halves[0].t),
    widthEndCents: fit.at(halves[halves.length - 1].t),
    halfCycles: halves.map((h) => ({ t: h.t, w: h.w })),
    // Peak-to-peak and trough-to-trough intervals are two interleaved series; an irregularity can show in only
    // one of them (test 7: symmetric cycles of alternating length keep peak-to-peak constant), so take the larger.
    periodCV: Math.max(cv(pp), cv(tt)),
    widthCV: cv(widths),
    ...base,
    centerMode: centerModeOf(base, opts.tol ?? P.freePlayTolCents.value),
  };
  if (opts.bpm) {
    m.pulsesPerBeat = (m.rateHz * 60) / opts.bpm;
    m.subdivision = nearestSubdivision(m.pulsesPerBeat);
  }
  // Onset: start of the first half-cycle wider than 15 c. Its starting extremum may sit on a flat, noisy stretch,
  // so the start is placed half a median period before the half-cycle's well-defined end (README › Decisions).
  const first = halves.find((h) => h.w > P.onsetHalfCycleCents.value);
  if (first && opts.attackTime !== undefined) {
    m.onsetTime = Math.max(opts.attackTime, first.end.t - median(periods) / 2);
    m.onsetMs = (m.onsetTime - opts.attackTime) * 1000;
  }
  return m;
}

export type Straight = { meanCents: number; stdCents: number; medianCents: number; sec: number };
export function straight(ct: Contour, from: number, to: number): Straight | null {
  const xs = ct.c.filter((_, i) => ct.t[i] >= from && ct.t[i] < to);
  if (!xs.length) return null;
  return { meanCents: mean(xs), stdCents: std(xs), medianCents: median(xs), sec: to - from };
}

/** Part of a contour, shifted by `shift` cents. */
export function slice(ct: Contour, from: number, to = Infinity, shift = 0): Contour {
  const idx = ct.t.map((x, i) => (x >= from && x < to ? i : -1)).filter((i) => i >= 0);
  return { t: idx.map((i) => ct.t[i]), c: idx.map((i) => ct.c[i] - shift), raw: idx.map((i) => ct.raw[i] - shift) };
}

/**
 * End slide: how far the last pitch lies outside the band the note covered just before the last 80 ms (over one
 * vibrato period, or 0.2 s for a straight note). A plain "change within 80 ms" would flag every vibrato: a 5 Hz,
 * 50 c vibrato moves 40 c in 80 ms by itself (README › Decisions).
 */
export function endSlide(ct: Contour, endTime: number, periodSec?: number) {
  const w = P.endSlideSec.value, span = periodSec ?? P.holdCycleFallbackSec.value;
  const before = ct.c.filter((_, i) => ct.t[i] >= endTime - w - span && ct.t[i] < endTime - w);
  const last = ct.c.filter((_, i) => ct.t[i] < endTime);
  if (!before.length || !last.length) return { slideCents: 0, flagged: false };
  const end = last[last.length - 1], lo = Math.min(...before), hi = Math.max(...before);
  const slideCents = end < lo ? end - lo : end > hi ? end - hi : 0;
  return { slideCents, flagged: Math.abs(slideCents) > P.endSlideCents.value };
}

/** Free play: the nearest semitone to the median pitch of the first 100 ms after the attack (spec). */
export function freeReference(note: Note, a4 = 440): { midi: number; hz: number } | null {
  const fs = note.frames.filter((f) => f.v && !f.dropped && !f.masked && f.t < note.attackTime + P.freeRefSec.value);
  const hz = median(fs.map((f) => f.hzF!));
  if (!(hz > 0)) return null;
  const midi = Math.round(hzToMidi(hz, a4));
  return { midi, hz: midiToHz(midi, a4) };
}

export type Bend = {
  bendCents: number;
  reached: boolean;
  reachTime?: number;
  reachMs?: number;
  shortfallCents?: number;
  overshootCents?: number;
  hold?: { from: number; to: number; vibrato: Vibrato };
  holdStdCents?: number;
  releaseStartTime?: number;
  landingTime?: number;
  landingCents?: number;
};

/** ct: cents relative to the fretted pitch. opts.tol: centerMode tolerance on the hold (the peak tolerance). */
export function bend(ct: Contour, opts: { attackTime: number; bendCents: number; tol?: number; bpm?: number; windowSec?: number }): Bend {
  const { t, c } = ct, n = c.length, target = opts.bendCents;
  const reachI = c.findIndex((x) => Math.abs(x - target) <= P.reachTolCents.value);
  if (reachI < 0) {
    // highest stable pitch: the maximum of a running median over the attack stability span
    const k = Math.max(1, Math.round(P.attackStableSec.value / ((t[n - 1] - t[0]) / Math.max(1, n - 1))));
    let best = -Infinity;
    for (let i = 0; i + k <= n; i++) best = Math.max(best, median(c.slice(i, i + k)));
    return { bendCents: target, reached: false, shortfallCents: target - best };
  }
  const out: Bend = { bendCents: target, reached: true, reachTime: t[reachI], reachMs: (t[reachI] - opts.attackTime) * 1000 };
  // landing: the first frame within ±15 c of the fretted pitch that stays there for 50 ms
  const tol = P.landingTolCents.value, hold = P.landingHoldSec.value;
  let landI = -1;
  for (let i = reachI + 1; i < n && landI < 0; i++) {
    if (Math.abs(c[i]) > tol) continue;
    let j = i;
    while (j + 1 < n && Math.abs(c[j + 1]) <= tol) j++;
    if (t[j] - t[i] >= hold - 1e-9) landI = i;
    else i = j;
  }
  // release start: the last downward crossing of (target − 50 c) before the landing, the one that keeps falling
  let relI = -1;
  for (let i = landI; i > reachI; i--) {
    if (c[i] < target - P.releaseDropCents.value && c[i - 1] >= target - P.releaseDropCents.value) {
      relI = i;
      break;
    }
  }
  const holdEnd = relI > 0 ? t[relI] : Infinity;
  const vib = vibrato(slice(ct, t[reachI], holdEnd, target), { tol: opts.tol, bpm: opts.bpm, attackTime: t[reachI], windowSec: opts.windowSec });
  out.hold = { from: t[reachI], to: relI > 0 ? t[relI] : t[n - 1], vibrato: vib };
  if (vib.status !== "ok") out.holdStdCents = std(slice(ct, t[reachI], holdEnd, target).c);
  const ovEnd = t[reachI] + (vib.status === "ok" ? 1 / vib.rateHz : P.holdCycleFallbackSec.value);
  let mx = -Infinity;
  for (let i = 0; i < n && t[i] <= ovEnd; i++) mx = Math.max(mx, c[i]);
  out.overshootCents = Math.max(0, mx - target);
  if (relI > 0) out.releaseStartTime = t[relI];
  if (landI > 0) {
    out.landingTime = t[landI];
    out.landingCents = median(c.filter((_, i) => t[i] >= t[landI] && t[i] <= t[landI] + hold + 1e-9));
  }
  return out;
}
