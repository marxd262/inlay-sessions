// Practice-time figures for the start page, Allgemein and a tool's own view: period totals, streak, the week per
// tool and the year as a calendar. Times overlapping within one key count once, as on the practice-time page.
import { byTool, dayStart, type Interval, totalsByTool } from "./practice";
import type { Tool } from "./types";

const MIN = 60_000;
/** A day counts as practised from one minute on. */
const PRACTISED_MS = MIN;
const HALF_DAY = 12 * 3_600_000;
/** Start of the next local day; aiming at noon keeps it right across summer time. */
const nextDay = (day: number) => dayStart(day + 36 * 3_600_000);
const prevDay = (day: number) => dayStart(day - HALF_DAY);

/** Total over the keys `match` accepts, from `from` to now. */
const total = (log: Interval[], from: number, now: number, match?: (key: string) => boolean) =>
  Object.entries(totalsByTool(log, from, now + 1)).reduce((n, [k, ms]) => n + (!match || match(k) ? ms : 0), 0);

/** Start of the day n days before today (n = 0: today). */
const daysBack = (now: number, n: number) => {
  let d = dayStart(now);
  for (let i = 0; i < n; i++) d = prevDay(d);
  return d;
};

export function periodTotals(log: Interval[], now: number, match?: (key: string) => boolean) {
  return { today: total(log, daysBack(now, 0), now, match), d7: total(log, daysBack(now, 6), now, match), d30: total(log, daysBack(now, 29), now, match), all: total(log, 0, now, match) };
}

/** ms per local day start: each key's intervals merged first, then cut at midnights. One pass over the log. */
function perDay(log: Interval[]): Map<number, number> {
  const byKey = new Map<string, Interval[]>();
  for (const iv of log) (byKey.get(iv.tool) ?? byKey.set(iv.tool, []).get(iv.tool)!).push(iv);
  const out = new Map<number, number>();
  for (const ivs of byKey.values()) {
    ivs.sort((a, b) => a.start - b.start);
    let s = -1;
    let e = -1;
    const flush = () => {
      for (let day = dayStart(s); day < e; day = nextDay(day)) {
        const ms = Math.min(e, nextDay(day)) - Math.max(s, day);
        if (ms > 0) out.set(day, (out.get(day) ?? 0) + ms);
      }
    };
    for (const iv of ivs) {
      if (iv.start <= e) e = Math.max(e, iv.end);
      else {
        if (e > s) flush();
        s = iv.start;
        e = iv.end;
      }
    }
    if (e > s) flush();
  }
  return out;
}

/** Days in a row with practice up to today; without practice today, up to yesterday. */
export function streak(log: Interval[], now: number): number {
  const days = perDay(log);
  let day = dayStart(now);
  if ((days.get(day) ?? 0) < PRACTISED_MS) day = prevDay(day);
  let n = 0;
  for (; (days.get(day) ?? 0) >= PRACTISED_MS; day = prevDay(day)) n++;
  return n;
}

export type YearCell = { day: number; ms: number; level: 0 | 1 | 2 | 3 | 4; future: boolean };
const levelOf = (ms: number): YearCell["level"] => (ms <= 0 ? 0 : ms < 15 * MIN ? 1 : ms < 30 * MIN ? 2 : ms < 60 * MIN ? 3 : 4);

/**
 * `weeks` weeks (Monday to Sunday) ending with the current one, or `back` whole windows earlier, with the practised
 * days and the longest run among them.
 */
export function yearCells(log: Interval[], now: number, opts: { weeks?: number; back?: number } = {}): { weeks: YearCell[][]; days: number; longest: number } {
  const count = opts.weeks ?? 53;
  const ms = perDay(log);
  const today = dayStart(now);
  let day = today;
  while (new Date(day).getDay() !== 1) day = prevDay(day); // Monday of this week
  for (let i = 0; i < ((opts.back ?? 0) + 1) * count * 7 - 7; i++) day = prevDay(day);
  const weeks: YearCell[][] = [];
  let days = 0;
  let run = 0;
  let longest = 0;
  for (let w = 0; w < count; w++) {
    const week: YearCell[] = [];
    for (let d = 0; d < 7; d++, day = nextDay(day)) {
      const v = day > today ? 0 : (ms.get(day) ?? 0);
      week.push({ day, ms: v, level: levelOf(v), future: day > today });
      if (v >= PRACTISED_MS) {
        days++;
        longest = Math.max(longest, ++run);
      } else if (day <= today) run = 0;
    }
    weeks.push(week);
  }
  return { weeks, days, longest };
}

/** The last 7 days up to today with the time per tool id ("shell" for time outside tools). */
export function weekByTool(log: Interval[], now: number): { from: number; byTool: Record<string, number> }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const from = daysBack(now, 6 - i);
    const to = i === 6 ? now + 1 : nextDay(from);
    const totals = byTool(totalsByTool(log, from, to));
    return { from, byTool: Object.fromEntries(Object.entries(totals).filter(([, v]) => v > 0)) };
  });
}

/** Colour of a tool (id or "<id>.<area>"): its place in the registry picks --tool-n; shell and unknown are neutral. */
export function toolColor(tools: Tool[], key: string): string {
  const i = tools.findIndex((t) => t.id === key.split(".")[0]);
  return i < 0 || i >= 6 ? "var(--tool-other)" : `var(--tool-${i + 1})`; // six colours in styles.css
}
