// How an exercise's values develop over its runs: one series per graded value (and per note where the notes have
// different targets, e.g. three widths), one point per run = the median over its notes. Pure.
import type { StoredAttempt } from "../data";
import { median } from "../../../shared/measure/stats";
import { expandPlan, grade, rangeOf, slotTargets, type Exercise, type Item, type TargetKey, type Targets } from "./grade";

export type TrendPoint = { ts: number; value: number; status: "pass" | "near" | "miss" };
export type Series = { key: TargetKey; item: Item | null; range: { min?: number; max?: number }; source: string; points: TrendPoint[] };

const NOT_PLOTTED = new Set(["centerMode", "endSlide"]); // values, not numbers

export function trendSeries(ex: Exercise, attempts: StoredAttempt[], margin: number, last = 20): Series[] {
  const slots = expandPlan(ex, 0).slots;
  const keys = new Set<TargetKey>();
  for (const sl of slots) for (const k of Object.keys(slotTargets(ex, sl.item)) as (keyof Targets)[]) if (k !== "centerTolCents" && !NOT_PLOTTED.has(k)) keys.add(k as TargetKey);
  const out: Series[] = [];
  const recent = attempts.slice(-last);
  for (const key of keys) {
    // slots that share the same target for this key form one series
    const groups = new Map<string, { item: Item; slots: number[] }>();
    for (const sl of slots) {
      const tg = slotTargets(ex, sl.item)[key];
      if (!tg) continue;
      const id = JSON.stringify(tg);
      if (!groups.has(id)) groups.set(id, { item: sl.item, slots: [] });
      groups.get(id)!.slots.push(sl.index);
    }
    for (const g of groups.values()) {
      const tg = slotTargets(ex, g.item)[key]!;
      const range = rangeOf(key, tg) as { min?: number; max?: number };
      const points: TrendPoint[] = [];
      for (const a of recent) {
        const vals = a.notes.filter((n) => g.slots.includes(n.slot) && typeof n.values[key] === "number").map((n) => n.values[key] as number);
        if (!vals.length) continue;
        const value = median(vals);
        points.push({ ts: a.ts, value, status: grade(value, range, margin).status });
      }
      out.push({ key, item: groups.size > 1 ? g.item : null, range, source: tg.source, points });
    }
  }
  return out;
}
