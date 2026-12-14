// FSRS-7: formulas and default weights from ts-fsrs 6.0.1 (MIT, notice in the HTML pages); checked against its output.
import { type Attempt, type CardStats, effectiveMs } from "./stats";

/** Again, Hard, Good. Easy is never given: a fast answer is what the target asks for. */
export type Grade = 1 | 2 | 3;
/** Long and short stability in days, difficulty 1–10, and when the last answer was given. */
export type Memory = { s: number; fast: number; d: number; last: number };

/** A card is due when its chance of being recalled falls below this … */
export const RETENTION = 0.9;
/** … and at the latest this many days after its last answer. */
export const CAP_DAYS = 30;

const DAY_MS = 86_400_000;
const W = [
  0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0, 1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1, 1.3207, 0.6707,
  3.8668, 0.4416, 0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464, 0.1433, 0.7145, 0, 0.5667, 0.3734, 0.5333, 0.3048,
];
const LONG = 7; // where the weights of the long and of the short stability start
const SHORT = 15;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round8 = (v: number) => Math.round(v * 1e8) / 1e8;
const stability = (v: number) => clamp(round8(v), 1e-4, 36_500);
const difficulty = (v: number) => clamp(round8(v), 1, 10);
const firstDifficulty = (grade: number) => W[4] - Math.exp(W[5] * (grade - 1)) + 1;
const daysSince = (m: Memory, now: number) => Math.max(0, now - m.last) / DAY_MS; // a clock set back: no time passed

/** Wrong, or so slow that the note was worked out instead of known, counts as forgotten. */
export function gradeOf(a: Attempt, targetMs: number): Grade {
  const ms = effectiveMs(a);
  return !a.correct || ms >= 2 * targetMs ? 1 : ms > targetMs ? 2 : 3;
}

/** Recall of the short trace alone. */
function fastRecall(fast: number, days: number): number {
  const decay = -clamp(W[23] * fast ** (W[33] - 0.3), 0.01, 0.95);
  const scale = (Math.exp(Math.min(Math.log(W[25]) / decay, 60)) - 1) / fast;
  return (1 + scale * days) ** decay;
}

function recall(m: Memory, days: number): number {
  const decay = -W[24];
  const scale = ((W[26] ** (1 / decay) - 1) * Math.exp((m.d - 5) * (W[32] - 0.3))) / m.s;
  const slow = (1 + scale * days) ** decay;
  const fastWeight = W[27] * m.fast ** -W[29];
  const slowWeight = W[28] * m.s ** W[30] * Math.exp((m.d - 5) * (W[31] - 0.5));
  return ((fastWeight * fastRecall(m.fast, days) + slowWeight * slow) / (fastWeight + slowWeight)) * 0.99998 + 1e-5;
}

/** Stability after an answer; `w` is LONG or SHORT, `r` the recall of that trace at the answer. */
function nextStability(s: number, d: number, r: number, grade: Grade, w: number): number {
  const lapsed = Math.min(s, W[w + 3] * ((s + 1) ** W[w + 4] - 1) * Math.exp((1 - r) * W[w + 5]));
  if (grade === 1) return lapsed;
  const growth = Math.exp(W[w] - 1.5) * (11 - d) * s ** -W[w + 1] * (Math.exp((1 - r) * W[w + 2]) - 1) * (grade === 2 ? W[w + 6] : 1);
  return Math.max(lapsed, s * (1 + growth));
}

export function nextMemory(m: Memory | null, grade: Grade, ts: number): Memory {
  if (!m) {
    const s = W[grade - 1];
    return { s: stability(s), fast: stability(s * 0.8), d: difficulty(firstDifficulty(grade)), last: ts };
  }
  const days = daysSince(m, ts);
  const r = recall(m, days);
  const s = nextStability(m.s, m.d, r, grade, LONG);
  let fast = nextStability(m.fast, m.d, fastRecall(m.fast, days), grade, SHORT);
  if (grade === 1) fast = Math.min(fast, s * 0.8);
  const delta = -W[6] * (grade - 3) * (grade === 1 ? r + 0.1 : 1);
  const d = 0.01 * firstDifficulty(4) + 0.99 * (m.d + ((10 - m.d) * delta) / 9);
  return { s: stability(s), fast: stability(fast), d: difficulty(d), last: ts };
}

// Replaying years of answers for every card on every question would be felt; attempts arrays are never changed in place.
const cache = new WeakMap<Attempt[], { targetMs: number; scale: number; memory: Memory }>();

/** The memory state of a card, replayed from its answers; null when it was never answered. */
export function memoryOf(s: CardStats | undefined, targetMs: number): Memory | null {
  if (!s?.attempts.length) return null;
  const scale = effectiveMs({ ts: 0, ms: 1, correct: true, input: "guitar" });
  const hit = cache.get(s.attempts);
  if (hit && hit.targetMs === targetMs && hit.scale === scale) return hit.memory;
  let m: Memory | null = null;
  for (const a of s.attempts) m = nextMemory(m, gradeOf(a, targetMs), a.ts);
  cache.set(s.attempts, { targetMs, scale, memory: m! });
  return m;
}

/** Chance (0–1) that the card is still known at `now`. */
export const recallAt = (m: Memory, now: number): number => recall(m, daysSince(m, now));

/** Due only because of CAP_DAYS: the note itself is probably still there. */
export const dueByCap = (m: Memory, now: number): boolean => dueAt(m) <= now && recallAt(m, now) >= RETENTION;

/** When the card should be asked again. */
export function dueAt(m: Memory): number {
  if (recall(m, CAP_DAYS) >= RETENTION) return m.last + CAP_DAYS * DAY_MS;
  let low = 0;
  let high = CAP_DAYS;
  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    if (recall(m, mid) > RETENTION) low = mid;
    else high = mid;
  }
  return m.last + high * DAY_MS;
}
