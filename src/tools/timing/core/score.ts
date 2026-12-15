// Scoring a round: strokes to beats, the Grundbeat's reference, and the pause series' re-entries and tempo.
import { type Input, type Plan, TOL_MS } from "./plan";

export type Ref = { mean: number; sd: number };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a: number[]) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)));
const refOf = (a: number[]): Ref => (a.length ? { mean: mean(a), sd: sd(a) } : { mean: 0, sd: 0 });
const afterPause = (p: Plan, i: number) => i > 0 && p.beats[i].click && !p.beats[i - 1].click;

/** Strokes to beats, in order; pause beats and the first beat after a pause look around where the last found stroke lay. */
export function match(plan: Plan, strokes: number[]): (number | null)[] {
  const s = [...strokes].sort((a, b) => a - b), used = new Set<number>(), half = plan.spb / 2;
  let last = 0;
  return plan.beats.map((b, i) => {
    // without the click the player keeps their own time: follow it, or a drift past half a beat lands on the neighbour
    const at = b.t + (!b.click || afterPause(plan, i) ? last : 0);
    let best = -1;
    for (let j = 0; j < s.length; j++) if (!used.has(j) && Math.abs(s[j] - at) <= half && (best < 0 || Math.abs(s[j] - at) < Math.abs(s[best] - at))) best = j;
    if (best < 0) return null;
    used.add(best);
    return (last = s[best] - b.t);
  });
}

export type GrundResult = { offs: (number | null)[]; found: number; total: number; ref: Ref | null };
const MIN_FOUND = 24; // of 32: fewer strokes make no reference

export function scoreGrund(plan: Plan, strokes: number[]): GrundResult {
  const offs = match(plan, strokes), got = offs.filter((o): o is number => o !== null);
  return { offs, found: got.length, total: offs.length, ref: got.length >= MIN_FOUND ? refOf(got) : null };
}

export type Pause = { beats: number[]; reentry: number | null; slope: number | null };
export type PResult = {
  offs: (number | null)[]; found: number; total: number; ref: Ref; ownRef: boolean; pauses: Pause[];
  tempo: number | null; lean: "rush" | "drag" | "hold" | null; worst: number | null; pass: boolean;
};

/** Least-squares slope of y over its position; null under two points. */
function slopeOf(ys: (number | null)[]): number | null {
  const pts = ys.flatMap((y, x) => (y === null ? [] : [{ x, y }]));
  if (pts.length < 2) return null;
  const mx = mean(pts.map((q) => q.x)), my = mean(pts.map((q) => q.y));
  return pts.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / pts.reduce((a, q) => a + (q.x - mx) ** 2, 0);
}

export function scoreP(plan: Plan, strokes: number[], ref: Ref | null): PResult {
  const offs = match(plan, strokes), B = plan.beats;
  // without a Grundbeat: this round's click bars, but not the bar after a pause (the re-entry would measure itself)
  const reBars = new Set(B.filter((_, i) => afterPause(plan, i)).map((b) => b.bar));
  const own = refOf(B.flatMap((b, i) => (b.click && !reBars.has(b.bar) && offs[i] !== null ? [offs[i]!] : [])));
  const r = ref ?? own;
  const pauses: Pause[] = [];
  B.forEach((b, i) => {
    if (b.click) return;
    if (i === 0 || B[i - 1].click) pauses.push({ beats: [], reentry: null, slope: null });
    pauses.at(-1)!.beats.push(i);
  });
  for (const ps of pauses) {
    const next = ps.beats.at(-1)! + 1;
    ps.reentry = next < B.length && offs[next] !== null ? offs[next]! - r.mean : null;
    ps.slope = slopeOf(ps.beats.map((i) => offs[i]));
  }
  const slopes = pauses.flatMap((ps) => (ps.slope === null ? [] : [ps.slope]));
  const drift = slopes.length ? mean(slopes) : null;
  const re = pauses.flatMap((ps) => (ps.reentry === null ? [] : [ps.reentry]));
  const got = offs.filter((o) => o !== null).length;
  return {
    offs, found: got, total: offs.length, ref: r, ownRef: !ref, pauses,
    tempo: drift === null ? null : 60000 / (plan.spb + drift),
    lean: drift === null ? null : drift < -0.3 ? "rush" : drift > 0.3 ? "drag" : "hold",
    worst: re.length ? re.reduce((w, v) => (Math.abs(v) > Math.abs(w) ? v : w)) : null,
    pass: pauses.every((ps) => ps.reentry !== null && Math.abs(ps.reentry) <= TOL_MS.value),
  };
}

export type RunLike = { ts: number; ex: string; bpm: number; input: Input; ref: Ref | null };
const BPM_SPAN = 15; // a reference holds for tempos this close to where it was measured

/** The newest Grundbeat run of today (local date) with this input and within ±15 BPM, or null. */
export function refFor(runs: RunLike[], input: Input, bpm: number, now: number): (Ref & { bpm: number }) | null {
  const day = new Date(now).toDateString();
  let best: RunLike | null = null;
  for (const r of runs)
    if (r.ex === "grund" && r.ref && r.input === input && Math.abs(r.bpm - bpm) <= BPM_SPAN && new Date(r.ts).toDateString() === day && (!best || r.ts > best.ts)) best = r;
  return best ? { mean: best.ref!.mean, sd: best.ref!.sd, bpm: best.bpm } : null;
}

/** Passes counted from the newest run back (in a row) or all of them; a run without a verdict never passes. */
export function passCount(runs: { pass: boolean | null }[], inARow: boolean): number {
  if (!inARow) return runs.filter((r) => r.pass === true).length;
  let n = 0;
  for (let i = runs.length - 1; i >= 0 && runs[i].pass === true; i--) n++;
  return n;
}
