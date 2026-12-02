// Scheduling an exercise, matching detected notes to its slots, and grading against the targets. Pure.
import { bend, contour, endSlide, slice, straight, vibrato, type Bend, type CenterMode, type Contour, type Straight, type Vibrato } from "../../../shared/measure/analysis";
import { midiToHz, parseNote, stringFretMidi } from "../../../shared/measure/notes";
import { P } from "../../../shared/measure/params";
import { median } from "../../../shared/measure/stats";
import type { Note } from "../../../shared/measure/tracker";
import type { Text } from "../ui/i18n";

export type Src = { source: string };
export type Range = { min?: number; max?: number } & Src;
export type Targets = {
  /** Tolerance for centerMode (spec: the exercise's own trough or peak tolerance). */
  centerTolCents?: { value: number } & Src;
  centerMode?: { value: CenterMode } & Src;
  troughCents?: Range;
  peakCents?: Range;
  widthCents?: Range;
  rateHz?: Range;
  periodCV?: Range;
  widthCV?: Range;
  centerCents?: Range;
  pulsesPerBeat?: { target: number; tolPct: number } & Src;
  stopMs?: Range;
  endSlide?: { value: boolean } & Src;
  reachMs?: Range;
  overshootCents?: Range;
  straightStdCents?: Range;
  straightMeanCents?: Range;
  onsetBeats?: { tolBeats: number } & Src;
  landingCents?: Range;
  landingBeatMs?: Range;
};
export type TargetKey = Exclude<keyof Targets, "centerTolCents">;

export type Item = {
  /** Guitar numbering: 1 = high e … 6 = low E. */
  string?: number;
  fret?: number;
  note?: string;
  beats: number;
  repeat?: number;
  rest?: boolean;
  /** Bend size in cents above the fretted pitch. */
  bend?: number;
  /** Beats after the note start where the release should land. */
  releaseBeat?: number;
  /** Beats after the note start where the straight part ends and the vibrato part begins. */
  split?: number;
  /** Beats after the note start where the vibrato should begin. */
  onsetBeat?: number;
  label?: Text;
  targets?: Targets;
};
export type Segment = { bpm?: number; countIn?: boolean; repeat?: number; items: Item[] };
export type GroupTarget = { kind: "rateNearMedian"; pct: number; source: string } | { kind: "rateRisesWithTempo" | "widthNotSmallerAtFastest"; source: string };
export type Exercise = {
  step: string;
  title: Text;
  instructions: Text;
  /** Assumptions added to close gaps in the spec ([A] in the table). */
  assumptions?: Text[];
  bpm: { default: number; min: number; max: number; source: string };
  beatsPerBar?: number;
  segments: Segment[];
  targets: Targets;
  groupTargets?: GroupTarget[];
  passRule: { count: number; inARow: boolean; source: string };
};

import type { Click } from "../../../shared/measure/clicks";
export type { Click };
export type Slot = { index: number; segment: number; bpm: number; spb: number; start: number; end: number; item: Item; restAfter: number | null };
export type Plan = { clicks: Click[]; slots: Slot[]; end: number };

export const itemMidi = (it: Item) => (it.note ? parseNote(it.note)! : stringFretMidi(it.string!, it.fret!));

/** Clicks and note slots in AudioContext time. A one-bar count-in before the first segment and before any segment with countIn. */
export function expandPlan(ex: Exercise, startTime: number, bpm = ex.bpm.default, subdivision = 1): Plan {
  const clicks: Click[] = [], slots: Slot[] = [];
  const bpb = ex.beatsPerBar ?? 4;
  let t = startTime, beatNo = 0;
  ex.segments.forEach((seg, si) => {
    const segBpm = seg.bpm ?? bpm, spb = 60 / segBpm;
    const click = (countIn: boolean) => {
      clicks.push({ t, accent: beatNo % bpb === 0, countIn, sub: false, bpm: segBpm });
      for (let s = 1; s < subdivision; s++) clicks.push({ t: t + (s * spb) / subdivision, accent: false, countIn, sub: true, bpm: segBpm });
      t += spb;
      beatNo++;
    };
    if (si === 0 || seg.countIn) for (let b = 0; b < bpb; b++) click(true);
    const items: Item[] = [];
    for (let r = 0; r < (seg.repeat ?? 1); r++) for (const it of seg.items) for (let k = 0; k < (it.repeat ?? 1); k++) items.push(it);
    items.forEach((it, k) => {
      const start = t;
      for (let b = 0; b < it.beats; b++) click(false);
      if (!it.rest) slots.push({ index: slots.length, segment: si, bpm: segBpm, spb, start, end: t, item: it, restAfter: items[k + 1]?.rest ? t : null });
    });
  });
  return { clicks, slots, end: t };
}

/** Lowest expected pitch of an exercise (one semitone under its lowest target) for the analysis window. */
export function lowestHz(ex: Exercise, a4 = 440): number {
  const midis = ex.segments.flatMap((s) => s.items.filter((i) => !i.rest).map(itemMidi));
  return midiToHz(Math.min(...midis) - 1, a4);
}

/** The held note with the largest overlap with each slot (latency-corrected window). */
export function matchNotes(slots: Slot[], notes: Note[], latencySec: number): (Note | null)[] {
  return slots.map((s) => {
    const a = s.start + latencySec, b = s.end + latencySec;
    let best: Note | null = null, bestOv = 0;
    for (const n of notes) {
      if (!n.held) continue;
      const ov = Math.min(b, n.endTime) - Math.max(a, n.attackTime);
      if (ov > bestOv) {
        bestOv = ov;
        best = n;
      }
    }
    return best;
  });
}

export type Check = { key: string; value: unknown; range?: { min?: number; max?: number; value?: unknown }; source?: string; status: "pass" | "near" | "miss"; ratio: number; slot?: number; bpms?: number[] };
export type SlotResult = {
  slot: number;
  midi: number;
  refHz: number;
  bpm: number;
  label?: Text;
  found: boolean;
  attackTime?: number;
  endTime?: number;
  maskedShare?: number;
  unreliable?: boolean;
  contour?: Contour;
  vibrato?: Vibrato;
  bend?: Bend;
  straight?: Straight | null;
  relativeToStraight?: boolean;
  onsetBeats?: number;
  onsetErrMs?: number;
  landingBeatMs?: number;
  endSlide?: { slideCents: number; flagged: boolean };
  stopMs?: number;
  checks: Check[];
};

/** pass inside the range; near when outside by at most margin × range width; miss further out (spec). */
export function grade(value: unknown, range: { min?: number; max?: number; value?: unknown }, margin = P.nearMissMargin.value): Pick<Check, "status" | "ratio"> {
  if (value === undefined || value === null || (typeof value === "number" && Number.isNaN(value))) return { status: "miss", ratio: Infinity };
  if ("value" in range) return value === range.value ? { status: "pass", ratio: 0 } : { status: "miss", ratio: Infinity };
  const v = value as number, lo = range.min ?? -Infinity, hi = range.max ?? Infinity;
  if (v >= lo && v <= hi) return { status: "pass", ratio: 0 };
  const width = Number.isFinite(lo) && Number.isFinite(hi) ? hi - lo : Math.abs(Number.isFinite(hi) ? hi : lo) || 1;
  const ratio = (v < lo ? lo - v : v - hi) / width;
  return { status: ratio <= margin ? "near" : "miss", ratio };
}

const vib = (r: SlotResult) => (r.vibrato?.status === "ok" ? r.vibrato : undefined);
export const METRIC: Record<TargetKey, (r: SlotResult) => unknown> = {
  centerMode: (r) => vib(r)?.centerMode,
  troughCents: (r) => vib(r)?.troughOffsetCents,
  peakCents: (r) => vib(r)?.peakOffsetCents,
  widthCents: (r) => vib(r)?.widthCents,
  rateHz: (r) => vib(r)?.rateHz,
  periodCV: (r) => vib(r)?.periodCV,
  widthCV: (r) => vib(r)?.widthCV,
  centerCents: (r) => vib(r)?.centerCents,
  pulsesPerBeat: (r) => vib(r)?.pulsesPerBeat,
  stopMs: (r) => r.stopMs,
  endSlide: (r) => r.endSlide?.flagged,
  reachMs: (r) => r.bend?.reachMs,
  overshootCents: (r) => r.bend?.overshootCents,
  straightStdCents: (r) => r.straight?.stdCents,
  straightMeanCents: (r) => r.straight?.meanCents,
  onsetBeats: (r) => r.onsetBeats,
  landingCents: (r) => r.bend?.landingCents,
  landingBeatMs: (r) => r.landingBeatMs,
};

/** pulsesPerBeat and onsetBeats are written as target ± tolerance; everything else is a range or a value. */
export function rangeOf(key: TargetKey, tg: Targets[TargetKey]): { min?: number; max?: number; value?: unknown } {
  if (key === "pulsesPerBeat") {
    const p = tg as NonNullable<Targets["pulsesPerBeat"]>;
    return { min: p.target * (1 - p.tolPct / 100), max: p.target * (1 + p.tolPct / 100) };
  }
  if (key === "onsetBeats") {
    const o = tg as NonNullable<Targets["onsetBeats"]>;
    return { min: -o.tolBeats, max: o.tolBeats };
  }
  const { source: _s, ...range } = tg as Range;
  return range;
}

export function slotTargets(ex: Exercise, it: Item): Targets {
  return { ...ex.targets, ...it.targets };
}

/** Every metric the targets refer to, for one slot and its note. */
export function analyzeSlot(slot: Slot, note: Note | null, ctx: { a4: number; latencySec: number; centerTolCents: number; windowSec: number }): SlotResult {
  const it = slot.item, L = ctx.latencySec, spb = slot.spb;
  const midi = itemMidi(it), refHz = midiToHz(midi, ctx.a4);
  const r: SlotResult = { slot: slot.index, midi, refHz, bpm: slot.bpm, label: it.label, found: !!note, checks: [] };
  if (!note) return r;
  Object.assign(r, { attackTime: note.attackTime, endTime: note.endTime, maskedShare: note.maskedShare, unreliable: note.maskedShare > P.maskShareMax.value });
  const tol = ctx.centerTolCents, w = ctx.windowSec;
  const full = contour(note, refHz);
  r.contour = full;
  if (it.bend) {
    r.bend = bend(full, { attackTime: note.attackTime, bendCents: it.bend, tol, bpm: slot.bpm, windowSec: w });
    r.vibrato = r.bend.hold?.vibrato;
    if (it.releaseBeat !== undefined && r.bend.landingTime !== undefined) r.landingBeatMs = (r.bend.landingTime - (slot.start + it.releaseBeat * spb + L)) * 1000;
  } else if (it.split !== undefined) {
    const split = slot.start + it.split * spb + L;
    r.straight = straight(full, note.attackTime, split);
    r.vibrato = vibrato(slice(full, split, Infinity, r.straight?.medianCents ?? 0), { tol, bpm: slot.bpm, attackTime: split, windowSec: w });
    r.relativeToStraight = true;
  } else {
    r.vibrato = vibrato(full, { tol, bpm: slot.bpm, attackTime: note.attackTime, windowSec: w });
    const onset = r.vibrato.status === "ok" ? r.vibrato.onsetTime : undefined;
    if (onset !== undefined && onset - note.attackTime >= P.straightMinSec.value) r.straight = straight(full, note.attackTime, onset);
    if (it.onsetBeat !== undefined && onset !== undefined) {
      r.onsetBeats = (onset - (slot.start + L)) / spb - it.onsetBeat;
      r.onsetErrMs = r.onsetBeats * spb * 1000;
    }
  }
  const v = vib(r);
  r.endSlide = endSlide(full, note.endTime, v ? 1 / v.rateHz : undefined);
  if (slot.restAfter !== null) r.stopMs = (note.endTime - (slot.restAfter + L)) * 1000;
  return r;
}

export function checkSlot(r: SlotResult, targets: Targets, margin: number): Check[] {
  const out: Check[] = [];
  for (const [key, tg] of Object.entries(targets) as [keyof Targets, Targets[keyof Targets]][]) {
    if (key === "centerTolCents" || !tg) continue;
    const value = METRIC[key](r), range = rangeOf(key, tg);
    out.push({ key, value, range, source: tg.source, ...grade(value, range, margin) });
  }
  return out;
}

/** Exercise-level checks that compare notes with each other. */
export function groupChecks(ex: Exercise, results: SlotResult[], margin: number): Check[] {
  const out: Check[] = [];
  const ok = results.filter((r) => vib(r));
  for (const g of ex.groupTargets ?? []) {
    if (g.kind === "rateNearMedian") {
      const med = median(ok.map((r) => vib(r)!.rateHz));
      for (const r of results) {
        const v = vib(r), dev = v ? Math.abs(v.rateHz / med - 1) * 100 : undefined;
        out.push({ key: g.kind, slot: r.slot, value: dev, range: { max: g.pct }, source: g.source, ...grade(dev, { max: g.pct }, margin) });
      }
      continue;
    }
    const byBpm = new Map<number, number[]>();
    for (const r of ok) byBpm.set(r.bpm, [...(byBpm.get(r.bpm) ?? []), r.slot]);
    const bpms = [...byBpm.keys()].sort((a, b) => a - b);
    const at = (b: number, f: (r: SlotResult) => number) => median(byBpm.get(b)!.map((i) => f(results[i])));
    const rate = (b: number) => at(b, (r) => vib(r)!.rateHz), width = (b: number) => at(b, (r) => vib(r)!.widthCents);
    const tempos = [...new Set(results.map((r) => r.bpm))].length;
    if (bpms.length < tempos || bpms.length < 2) {
      out.push({ key: g.kind, value: null, source: g.source, status: "miss", ratio: Infinity });
    } else if (g.kind === "rateRisesWithTempo") {
      for (let i = 1; i < bpms.length; i++) {
        const pass = rate(bpms[i]) > rate(bpms[i - 1]);
        out.push({ key: g.kind, value: [rate(bpms[i - 1]), rate(bpms[i])], bpms: [bpms[i - 1], bpms[i]], source: g.source, status: pass ? "pass" : "miss", ratio: pass ? 0 : Infinity });
      }
    } else {
      const lo = bpms[0], hi = bpms[bpms.length - 1], pass = width(hi) >= width(lo);
      out.push({ key: g.kind, value: [width(lo), width(hi)], bpms: [lo, hi], source: g.source, status: pass ? "pass" : "miss", ratio: pass ? 0 : Infinity });
    }
  }
  return out;
}

export type Attempt = { results: SlotResult[]; attemptChecks: Check[]; pass: boolean };

export function gradeAttempt(ex: Exercise, plan: Plan, notes: Note[], ctx: { a4: number; latencySec: number; windowSec: number; nearMissMargin: number }): Attempt {
  const matched = matchNotes(plan.slots, notes, ctx.latencySec);
  const results = plan.slots.map((slot, i) => {
    const targets = slotTargets(ex, slot.item);
    const r = analyzeSlot(slot, matched[i], { ...ctx, centerTolCents: targets.centerTolCents?.value ?? P.freePlayTolCents.value });
    r.checks = r.found ? checkSlot(r, targets, ctx.nearMissMargin) : [{ key: "found", value: false, status: "miss", ratio: Infinity }];
    return r;
  });
  const group = groupChecks(ex, results, ctx.nearMissMargin);
  for (const c of group) if (c.slot !== undefined) results[c.slot].checks.push(c);
  const attemptChecks = group.filter((c) => c.slot === undefined);
  const pass = results.every((r) => r.checks.every((c) => c.status === "pass")) && attemptChecks.every((c) => c.status === "pass");
  return { results, attemptChecks, pass };
}

/** Passing attempts in a row (from the newest backwards) or in total. */
export function passCount(attempts: { pass: boolean }[], inARow: boolean): number {
  if (!inARow) return attempts.filter((a) => a.pass).length;
  let n = 0;
  for (let i = attempts.length - 1; i >= 0 && attempts[i].pass; i--) n++;
  return n;
}

/** The check that misses most, relative to its range. */
export function mainIssue(checks: Check[]): Check | null {
  let worst: Check | null = null;
  for (const c of checks) if (c.status !== "pass" && (!worst || c.ratio > worst.ratio)) worst = c;
  return worst;
}
