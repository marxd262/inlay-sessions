// Numbers, labels and the one-line main point for results, in the current language. The tool reports measurements
// against targets; it never says a take "sounded good".
import type { CenterMode, VibratoOk } from "../../../shared/measure/analysis";
import type { Check, SlotResult } from "../exercises/grade";
import { t } from "./i18n";

export const num = (x: number, d = 0) => x.toLocaleString(t().locale, { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
export const signed = (x: number, d = 0) => {
  const r = Math.round(x * 10 ** d) / 10 ** d; // the sign of what is shown, so −0,3 never reads "−0"
  return (r > 0 ? "+" : r < 0 ? "−" : "±") + num(Math.abs(r), d);
};
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const dbfs = (lin: number) => (lin > 0 ? 20 * Math.log10(lin) : -Infinity);
export const kbd = (k: string) => `<span class="kbd">${k}</span>`;

/** "24 min" / "1 h 4 min" (NoteLearner) */
export function durationText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

export const label = (key: string) => (t().metric as unknown as Record<string, string>)[key] ?? key;
export const modeText = (m: string) => t().mode[m] ?? m;

const UNIT: Record<string, (x: number) => string> = {
  troughCents: (x) => `${signed(x)} c`,
  peakCents: (x) => `${signed(x)} c`,
  widthCents: (x) => `${num(x)} c`,
  rateHz: (x) => `${num(x, 1)} Hz`,
  periodCV: (x) => `${num(x * 100)} %`,
  widthCV: (x) => `${num(x * 100)} %`,
  centerCents: (x) => `${signed(x)} c`,
  pulsesPerBeat: (x) => num(x, 2),
  stopMs: (x) => `${signed(x)} ms`,
  reachMs: (x) => `${num(x)} ms`,
  overshootCents: (x) => `${num(x)} c`,
  straightStdCents: (x) => `${num(x, 1)} c`,
  straightMeanCents: (x) => `${signed(x)} c`,
  onsetBeats: (x) => `${signed(x, 2)} ${t().metric.beats}`,
  landingCents: (x) => `${signed(x)} c`,
  landingBeatMs: (x) => `${signed(x)} ms`,
  rateNearMedian: (x) => `${num(x)} %`,
};

export function fmtValue(key: string, v: unknown, r?: SlotResult): string {
  if (v === undefined || v === null || (typeof v === "number" && Number.isNaN(v))) return "–";
  if (key === "centerMode") return modeText(v as string);
  if (key === "endSlide") return v ? t().metric.yes : t().metric.no;
  if (key === "onsetBeats" && r?.onsetErrMs !== undefined) return `${signed(r.onsetErrMs)} ms`;
  if (Array.isArray(v)) return v.map((x) => (key === "widthNotSmallerAtFastest" ? `${num(x)} c` : `${num(x, 1)} Hz`)).join(" → ");
  if (typeof v === "number") return (UNIT[key] ?? ((x: number) => num(x, 1)))(v);
  return String(v);
}

export function fmtRange(key: string, rg: Check["range"], bpm?: number): string {
  if (!rg) return "";
  if ("value" in rg) return key === "centerMode" ? modeText(rg.value as string) : key === "endSlide" ? (rg.value ? t().metric.yes : t().metric.no) : String(rg.value);
  if (key === "onsetBeats" && bpm) return `±${num((rg.max! * 60000) / bpm)} ms`;
  const f = UNIT[key] ?? ((x: number) => num(x, 2));
  const plain = (x: number) => f(x).replace(/^[+±]/, "");
  if (rg.min !== undefined && rg.max !== undefined) {
    if (rg.min === -rg.max) return `±${plain(rg.max).replace(/^−/, "")}`;
    const a = f(rg.min), b = f(rg.max), unit = / \S+$/.exec(b)?.[0] ?? "";
    // "30–70 c"; with a negative end "−50 bis −20 c" (a dash between minus signs is hard to read)
    return rg.min < 0 || rg.max < 0 ? `${a.slice(0, a.length - unit.length)} ${t().metric.to} ${b}` : `${a.slice(0, a.length - unit.length)}–${b}`;
  }
  if (rg.max !== undefined) return `≤ ${plain(rg.max)}`;
  if (rg.min !== undefined) return `≥ ${plain(rg.min)}`;
  return "";
}

/** One line on the check that misses most (a caption, so no closing period). */
export function issueText(c: Check, r?: SlotResult): string {
  const T = t().issue, v = c.value as number;
  const vib = r?.vibrato?.status === "ok" ? (r.vibrato as VibratoOk) : undefined;
  const ref = r?.bend ? "bend" : r?.relativeToStraight ? "straight" : "fret";
  const side = (x: number) => T.side(x, ref);
  switch (c.key) {
    case "found":
      return T.notFound;
    case "widthCents":
      if (vib) {
        const lo = c.range?.min ?? -Infinity, hi = c.range?.max ?? Infinity, inR = (x: number) => x >= lo && x <= hi;
        if (inR(vib.widthStartCents) !== inR(vib.widthEndCents)) return T.widthTrend(vib.widthEndCents > vib.widthStartCents, vib.widthStartCents, vib.widthEndCents);
      }
      return T.width(v, fmtRange(c.key, c.range));
    case "troughCents":
      return T.trough(v > 0, side(v));
    case "peakCents":
      return T.peak(side(v));
    case "pulsesPerBeat":
      if (vib) return T.pulses(vib.rateHz, v, (c.range!.min! + c.range!.max!) / 2);
      break;
    case "rateHz":
      return T.rate(v, fmtRange(c.key, c.range));
    case "periodCV":
      return T.periodCV(v);
    case "widthCV":
      return T.widthCV(v);
    case "centerMode":
      if (c.value === undefined) break;
      if (c.value === "drifting" && vib) return T.drift(vib.centerDriftCents);
      if (c.value === "offset" && vib) return T.offset(side(vib.troughOffsetCents), side(vib.peakOffsetCents));
      return T.modeWrong(modeText(c.value as CenterMode), modeText(c.range!.value as CenterMode));
    case "centerCents":
      return T.center(side(v));
    case "stopMs":
      return T.stop(v);
    case "endSlide":
      return T.slide(r?.endSlide?.slideCents ?? 0);
    case "reachMs":
      if (r?.bend && !r.bend.reached) return T.notReached(r.bend.shortfallCents ?? 0);
      return T.reach(v, fmtRange(c.key, c.range));
    case "overshootCents":
      return T.overshoot(v);
    case "straightStdCents":
      return T.straightStd(v);
    case "straightMeanCents":
      return T.straightMean(side(v));
    case "onsetBeats":
      return T.onset(r?.onsetErrMs ?? 0);
    case "landingCents":
      return T.landing(side(v));
    case "landingBeatMs":
      return T.landingBeat(v);
    case "rateNearMedian":
      return T.rateNearMedian(v);
    case "rateRisesWithTempo": {
      const [a, b] = (c.value as number[] | null) ?? [];
      return a === undefined ? T.rateRisesMissing : T.rateRises(a, b, c.bpms![0], c.bpms![1]);
    }
    case "widthNotSmallerAtFastest": {
      const [a, b] = (c.value as number[] | null) ?? [];
      return a === undefined ? T.widthFastestMissing : T.widthFastest(a, b, c.bpms![0], c.bpms![1]);
    }
  }
  if (r?.vibrato?.status === "few") return T.few(r.vibrato.cycles);
  if (r?.vibrato?.status === "none") return T.none;
  return `${label(c.key)}: ${fmtValue(c.key, c.value, r)}`;
}

export const isUnverified = (source?: string) => !!source && source.startsWith("UNVERIFIED");
