// Turns an exercise's config into plain language: what to play when, what counts as passed, where the target
// zones lie on the curve, and an example curve that meets every target. Everything is derived from the config,
// so edited targets show up here too (explain.test.ts checks that every example passes).
import { P } from "../../../shared/measure/params";
import { expandPlan, slotTargets, type Exercise, type Item, type Range, type Slot, type Targets } from "../exercises/grade";
import { t, tx } from "./i18n";
import { sample, type CurveState, type CurveWindow, type Point, type Zone } from "../../../shared/measure/ui/live";

const mid = (r?: Range) => (r ? ((r.min ?? r.max ?? 0) + (r.max ?? r.min ?? 0)) / 2 : undefined);
const isPm = (r: Range) => r.min !== undefined && r.min === -(r.max ?? NaN);

/** What to play, in order, with the timing (one line per item; repeats folded). */
export function steps(ex: Exercise): string[] {
  const E = t().explain, bpb = ex.beatsPerBar ?? 4, out: string[] = [];
  ex.segments.forEach((seg, si) => {
    if (si === 0 || seg.countIn) out.push(E.countIn(seg.bpm ?? null, bpb));
    seg.items.forEach((it, k) => {
      const rep = (it.repeat ?? 1) > 1 ? `${it.repeat}× ` : "";
      const len = E.bars(it.beats, bpb);
      const what = it.rest ? E.rest(len)
        : it.bend ? E.bend(len, it.bend === 100, it.releaseBeat ?? null)
        : it.split !== undefined ? E.split(len, E.bars(it.split, bpb))
        : it.onsetBeat !== undefined ? E.onset(len, it.onsetBeat)
        : E.plain(len, it.beats > bpb);
      const times = k === seg.items.length - 1 && (seg.repeat ?? 1) > 1 ? E.times(seg.repeat!) : "";
      out.push(`${rep}${it.label ? `${tx(it.label)}, ` : ""}${what}${times}`);
    });
  });
  return out;
}

export const measureText = () => t().explain.measure(P.minCycles.value);

/** One plain sentence per target. Bends compare with the bend target, split notes with the straight note. */
export function sentence(key: keyof Targets, tg: NonNullable<Targets[keyof Targets]>, it: Item | null, bpm: number): string | null {
  const E = t().explain, r = tg as Range;
  const ref = E.ref[it?.bend ? "bend" : it?.split !== undefined ? "straight" : "fret"];
  const span = (unit: string) => E.span(r.min, r.max, unit);
  switch (key) {
    case "centerMode": {
      const v = (tg as { value: string }).value;
      return v === "above" ? E.above : v === "below" ? E.below : v === "around" ? E.around : null;
    }
    case "troughCents":
      return it?.bend ? E.troughBend(-(r.max ?? 0), -(r.min ?? 0), ref) : isPm(r) ? E.troughPm(r.max!, ref) : E.troughSpan(span("Cent"), ref);
    case "peakCents":
      return it?.bend ? E.peakBend(r.max!, ref) : E.peakSpan(span("Cent"), ref);
    case "widthCents":
      return E.width(span("Cent"));
    case "rateHz":
      return E.rate(span("").trim());
    case "periodCV":
      return E.periodCV(r.max! * 100);
    case "widthCV":
      return E.widthCV(r.max! * 100);
    case "centerCents":
      return E.center(r.max!);
    case "pulsesPerBeat": {
      const p = tg as { target: number; tolPct: number };
      return E.pulses(p.target, p.tolPct, bpm, (p.target * bpm) / 60);
    }
    case "stopMs":
      return E.stop(r.max!);
    case "endSlide":
      return E.slide(P.endSlideCents.value, P.endSlideSec.value * 1000);
    case "reachMs":
      return E.reach(r.max!, P.reachTolCents.value);
    case "overshootCents":
      return E.overshoot(r.max!);
    case "straightStdCents":
      return E.straightStd(r.max!);
    case "straightMeanCents":
      return E.straightMean(r.max!);
    case "onsetBeats":
      return E.onsetBeat(((tg as { tolBeats: number }).tolBeats * 60000) / bpm, bpm);
    case "landingCents":
      return E.landing(r.max!);
    case "landingBeatMs":
      return E.landingBeat(r.max!);
  }
  return null;
}

export function groupSentence(kind: string, pct?: number): string {
  const E = t().explain;
  return kind === "rateNearMedian" ? E.rateNearMedian(pct ?? 0) : kind === "rateRisesWithTempo" ? E.rateRises : E.widthFastest;
}

/** Target zones on the curve, in cents relative to the fretted pitch. */
export function zonesFor(ex: Exercise, it: Item): Zone[] {
  const Z = t().explain.zones, tg = slotTargets(ex, it), b = it.bend ?? 0, z: Zone[] = [];
  const add = (r: Range | undefined, label: string, off = 0) => r && z.push({ lo: (r.min ?? 0) + off, hi: (r.max ?? 0) + off, label });
  if (it.bend) {
    add(tg.peakCents, Z.peaks, b);
    add(tg.troughCents, Z.troughs, b);
    if (it.releaseBeat !== undefined) add(tg.landingCents, Z.landing);
    return z;
  }
  if (tg.centerMode?.value === "around" && tg.widthCents) {
    const w = tg.widthCents;
    z.push({ lo: (w.min ?? 0) / 2, hi: (w.max ?? 0) / 2, label: Z.peaks }, { lo: -(w.max ?? 0) / 2, hi: -(w.min ?? 0) / 2, label: Z.troughs });
    add(tg.centerCents, Z.center);
    return z;
  }
  const trough = mid(tg.troughCents) ?? 0;
  if (tg.peakCents) add(tg.peakCents, Z.peaks);
  else if (tg.widthCents) z.push({ lo: trough + (tg.widthCents.min ?? 0), hi: trough + (tg.widthCents.max ?? 0), label: Z.peaks });
  if (tg.troughCents) add(tg.troughCents, Z.troughs);
  else if (tg.straightMeanCents) add(tg.straightMeanCents, Z.straight);
  else z.push({ lo: -(tg.centerTolCents?.value ?? P.freePlayTolCents.value), hi: tg.centerTolCents?.value ?? P.freePlayTolCents.value, label: Z.troughs });
  return z;
}

/** Example contour (cents over seconds since the slot start) that meets the slot's targets. Illustration only. */
export function exampleCents(ex: Exercise, slot: Slot): (t: number) => number {
  const it = slot.item, tg = slotTargets(ex, it), spb = slot.spb;
  // tempo_width: the example gets faster and wider with the tempo, as its group targets ask (illustration only)
  const grows = ex.groupTargets?.some((g) => g.kind === "rateRisesWithTempo") ? (slot.bpm - ex.bpm.default) / 30 : 0;
  const rate = tg.pulsesPerBeat ? (tg.pulsesPerBeat.target * slot.bpm) / 60 : (mid(tg.rateHz) ?? 1 / P.holdCycleFallbackSec.value) + grows;
  const ATTACK = 0.05, RISE = 0.15, FALL = 0.1; // illustration only
  const end = slot.end - slot.start - (slot.restAfter === null ? 0.1 : 0);
  const on = (x: number) => x >= ATTACK && x < end;
  const wave = (x: number, from: number) => (1 - Math.cos(2 * Math.PI * rate * (x - from))) / 2;
  if (it.bend) {
    const w = -(mid(tg.troughCents) ?? -35) + (mid(tg.peakCents) ?? 0), peak = it.bend + (mid(tg.peakCents) ?? 0);
    const rel = it.releaseBeat !== undefined ? it.releaseBeat * spb : Infinity;
    return (x) => (!on(x) ? NaN : x < ATTACK + RISE ? (it.bend! * (x - ATTACK)) / RISE : x < rel - FALL ? peak - w * wave(x, ATTACK + RISE) : x < rel ? peak - (peak * (x - (rel - FALL))) / FALL : 0);
  }
  const w = (mid(tg.widthCents) ?? (tg.peakCents ? mid(tg.peakCents)! - (mid(tg.troughCents) ?? 0) : 50)) + grows * 10;
  const from = it.split !== undefined ? it.split * spb : it.onsetBeat !== undefined ? it.onsetBeat * spb : ATTACK;
  if (tg.centerMode?.value === "around") return (x) => (!on(x) ? NaN : x < from ? 0 : (mid(tg.centerCents) ?? 0) + (w / 2) * Math.sin(2 * Math.PI * rate * (x - from)));
  const trough = mid(tg.troughCents) ?? 0;
  return (x) => (!on(x) ? NaN : x < from ? 0 : trough + w * wave(x, from));
}

/** The slots worth showing as examples: the first of each distinct item (repeats left out). */
export function exampleSlots(ex: Exercise, bpm: number): Slot[] {
  const seen = new Set<Item>();
  return expandPlan(ex, 0, bpm).slots.filter((s) => !seen.has(s.item) && (seen.add(s.item), true));
}

/** Highest cent value any zone of the exercise reaches, for the curve's y range. */
export const yMaxFor = (ex: Exercise) =>
  Math.max(100, ...ex.segments.flatMap((g) => g.items.filter((i) => !i.rest).flatMap((i) => zonesFor(ex, i).map((z) => z.hi)))) + 40;

/** The example curve: one window per distinct note, each with its zones, all passing. */
export function exampleCurve(ex: Exercise, bpm: number): CurveState {
  let off = 0;
  const points: Point[] = [], windows: CurveWindow[] = [];
  const slots = exampleSlots(ex, bpm);
  slots.forEach((sl, k) => {
    const dur = sl.end - sl.start;
    points.push(...sample(exampleCents(ex, sl), off, off + dur, k));
    const name = slots.length > 1 ? t().exercise.table.tone(k + 1) : "";
    windows.push({ t0: off, t1: off + dur, label: [name, tx(sl.item.label)].filter(Boolean).join(" · "), zones: zonesFor(ex, sl.item), bendCents: sl.item.bend });
    off += dur;
  });
  return { t0: -0.1, t1: off, points, windows, yMin: -100, yMax: yMaxFor(ex) };
}

/**
 * The exercise at a glance, for its card in the list: the passing example as a small line, the target pitch dashed.
 * Each exercise is scaled to itself (at least −20…80 c), so a bend climbs far above the line and a vibrato stays near it.
 */
export function exampleGlyph(ex: Exercise): string {
  const { points, t0, t1 } = exampleCurve(ex, ex.bpm.default);
  const W = 240, H = 32, PAD = 2;
  const cs = points.map((p) => p.c).filter(Number.isFinite);
  const lo = Math.min(-20, ...cs), hi = Math.max(80, ...cs);
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const y = (c: number) => PAD + (1 - (c - lo) / (hi - lo)) * (H - 2 * PAD);
  const every = Math.max(1, Math.round(points.length / 400)); // about 400 points: smooth enough at this size
  let d = "", note = -1, pen = false;
  points.forEach((p, i) => {
    if (i % every) return;
    if (!Number.isFinite(p.c)) return void (pen = false); // between notes the line breaks
    d += `${pen && p.note === note ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.c).toFixed(1)}`;
    pen = true;
    note = p.note;
  });
  const zero = y(0).toFixed(1);
  return `<svg class="ex-glyph" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><line class="ex-glyph-zero" x1="0" x2="${W}" y1="${zero}" y2="${zero}"/><path d="${d}"/></svg>`;
}
