// Delay measurement (RiffQuest's "Calibrate timing" procedure) and click bleed. Pure functions on frames.
import { P } from "./params";
import { median } from "./stats";
import type { Frame } from "./tracker";

/** An onset between two frames: the short RMS crosses the threshold upwards, or jumps by repluckDb while sounding. */
export const isOnset = (a: number, b: number, thr: number) => (a < thr && b >= thr) || (a >= thr && b > 0 && 20 * Math.log10(b / a) >= P.repluckDb.value);

/** Onsets of a recording (see isOnset). */
export function onsets(frames: Frame[], thr: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < frames.length; i++) if (isOnset(frames[i - 1].rmsS, frames[i].rmsS, thr)) out.push(frames[i].t);
  return out;
}

/** For each scheduled click the onset nearest to it (within half a click interval); the median offset. */
export function measureLatency(frames: Frame[], clickTimes: number[], thr: number) {
  const ons = onsets(frames, thr);
  const gap = clickTimes.length > 1 ? (clickTimes[1] - clickTimes[0]) / 2 : 0.5;
  const offsets = clickTimes.map((ct) => {
    let best: number | null = null;
    for (const o of ons) if (Math.abs(o - ct) <= gap && (best === null || Math.abs(o - ct) < Math.abs(best - ct))) best = o;
    return best === null ? null : best - ct;
  });
  const found = offsets.filter((x): x is number => x !== null);
  return { offsets, found: found.length, latencySec: found.length ? median(found) : null };
}

export type Bleed = { startSec: number; endSec: number };

/** Mic only: from when to when after each scheduled click the short RMS stays above the threshold (widest over all clicks). */
export function measureBleed(frames: Frame[], clickTimes: number[], thr: number, maxSec = 0.5): Bleed | null {
  let start = Infinity, end = -Infinity;
  for (const ct of clickTimes) {
    const fs = frames.filter((f) => f.t >= ct && f.t <= ct + maxSec);
    const i = fs.findIndex((f) => f.rmsS >= thr);
    if (i < 0) continue;
    let j = i;
    while (j + 1 < fs.length && fs[j + 1].rmsS >= thr) j++;
    start = Math.min(start, fs[i].t - ct);
    end = Math.max(end, fs[j].t - ct);
  }
  return start === Infinity ? null : { startSec: start, endSec: end };
}

/** isMasked(t): the frame's analysis window overlaps a click's bleed (half a window added on each side). */
export function bleedMask(clickTimes: number[], bleed: Bleed | null, windowSec: number): (t: number) => boolean {
  if (!bleed) return () => false;
  const a = bleed.startSec - windowSec / 2, b = bleed.endSec + windowSec / 2;
  const ts = [...clickTimes].sort((x, y) => x - y);
  return (t) => {
    let lo = 0, hi = ts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ts[mid] + b < t) lo = mid + 1;
      else hi = mid - 1;
    }
    return lo < ts.length && t >= ts[lo] + a && t <= ts[lo] + b;
  };
}
