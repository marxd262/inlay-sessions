import { describe, expect, it } from "vitest";
import { dayStart, totalsByTool, type Interval } from "./practice";
import { periodTotals, streak, toolColor, weekByTool, yearCells } from "./practice-stats";
import { lastDays, sumMs } from "./practice-view";
import { testTool } from "./testing/test-tool";

const MIN = 60_000;
const at = (d: string) => new Date(d).getTime();
const NOW = at("2026-12-03T12:00:00"); // a Thursday
const prevDayOf = (day: number) => dayStart(day - 12 * 3_600_000);
const entry = (start: string, minutes: number, tool = "test.b"): Interval => ({ start: at(start), end: at(start) + minutes * MIN, tool });

describe("period totals", () => {
  it("match the practice-time page's numbers for the same log", () => {
    const log = [entry("2026-12-03T09:00:00", 24), entry("2026-12-02T18:00:00", 40, "test.other"), entry("2026-12-02T18:10:00", 20), entry("2026-11-20T18:00:00", 60, "shell"), entry("2026-09-01T18:00:00", 30)];
    const days = lastDays(log, 30, NOW, []);
    const page = (from: number) => sumMs(totalsByTool(log, from, NOW + 1));
    expect(periodTotals(log, NOW)).toEqual({ today: page(days[29].from), d7: page(days[23].from), d30: page(days[0].from), all: page(0) });
  });
  it("can be limited to one tool", () => {
    const log = [entry("2026-12-03T09:00:00", 24), entry("2026-12-03T10:00:00", 10, "shell")];
    expect(periodTotals(log, NOW, (k) => k.startsWith("test.")).today).toBe(24 * MIN);
  });
  it("empty log", () => {
    expect(periodTotals([], NOW)).toEqual({ today: 0, d7: 0, d30: 0, all: 0 });
    expect(streak([], NOW)).toBe(0);
    const y = yearCells([], NOW);
    expect(y.days).toBe(0);
    expect(y.longest).toBe(0);
    expect(y.weeks.flat().every((c) => c.level === 0)).toBe(true);
  });
});

describe("streak", () => {
  it("counts days in a row up to today", () => {
    expect(streak([entry("2026-12-01T09:00:00", 5), entry("2026-12-02T09:00:00", 5), entry("2026-12-03T09:00:00", 5)], NOW)).toBe(3);
  });
  it("without practice today it counts up to yesterday", () => {
    expect(streak([entry("2026-11-30T09:00:00", 5), entry("2026-12-01T09:00:00", 5), entry("2026-12-02T09:00:00", 5)], NOW)).toBe(3);
  });
  it("a gap ends it", () => {
    expect(streak([entry("2026-11-30T09:00:00", 5), entry("2026-12-02T09:00:00", 5), entry("2026-12-03T09:00:00", 5)], NOW)).toBe(2);
    expect(streak([entry("2026-12-01T09:00:00", 5), entry("2026-12-03T09:00:00", 5)], NOW)).toBe(1);
  });
  it("a day counts from one minute", () => {
    const short = { start: at("2026-12-03T09:00:00"), end: at("2026-12-03T09:00:59"), tool: "test.b" };
    expect(streak([short], NOW)).toBe(0);
    expect(streak([{ ...short, end: short.start + MIN }], NOW)).toBe(1);
  });
});

describe("year", () => {
  it("53 weeks of Monday to Sunday, the future empty", () => {
    const y = yearCells([], NOW);
    expect(y.weeks).toHaveLength(53);
    expect(y.weeks.every((w) => w.length === 7)).toBe(true);
    expect(new Date(y.weeks[0][0].day).getDay()).toBe(1); // Monday
    const last = y.weeks[52];
    expect(last[3].day).toBe(dayStart(NOW)); // Thursday is today
    expect(last[3].future).toBe(false);
    expect(last.slice(4).every((c) => c.future)).toBe(true);
  });
  it("levels at 0 / 14:59 / 15:00 / 59:59 / 60:00 minutes", () => {
    const sec = (s: number, day: string): Interval => ({ start: at(`${day}T09:00:00`), end: at(`${day}T09:00:00`) + s * 1000, tool: "test.b" });
    const y = yearCells([sec(14 * 60 + 59, "2026-11-25"), sec(15 * 60, "2026-11-26"), sec(59 * 60 + 59, "2026-11-27"), sec(60 * 60, "2026-11-28")], NOW);
    const level = (d: string) => y.weeks.flat().find((c) => c.day === dayStart(at(`${d}T12:00:00`)))!.level;
    expect([level("2026-11-24"), level("2026-11-25"), level("2026-11-26"), level("2026-11-27"), level("2026-11-28")]).toEqual([0, 1, 2, 3, 4]);
  });
  it("time across midnight counts for both days", () => {
    const y = yearCells([entry("2026-12-01T23:30:00", 60)], NOW);
    const ms = (d: string) => y.weeks.flat().find((c) => c.day === dayStart(at(`${d}T12:00:00`)))!.ms;
    expect([ms("2026-12-01"), ms("2026-12-02")]).toEqual([30 * MIN, 30 * MIN]);
  });
  it("the end of summer time moves no day", () => {
    // only meaningful where clocks change: the tests run in Europe/Berlin (vite.config.ts test.env), on any machine
    expect(new Date(2025, 0, 15).getTimezoneOffset()).not.toBe(new Date(2025, 6, 15).getTimezoneOffset());
    const y = yearCells([entry("2025-10-25T10:00:00", 20), entry("2025-10-26T10:00:00", 20), entry("2025-10-27T10:00:00", 20)], at("2025-10-30T12:00:00"));
    const days = y.weeks.flat().filter((c) => c.ms > 0).map((c) => new Date(c.day).getDate());
    expect(days).toEqual([25, 26, 27]);
    expect(new Set(y.weeks.flat().map((c) => new Date(c.day).toDateString())).size).toBe(371);
  });
  it("counts practised days and the longest run in the period", () => {
    const y = yearCells([entry("2026-06-01T09:00:00", 5), entry("2026-06-02T09:00:00", 5), entry("2026-06-03T09:00:00", 5), entry("2026-07-01T09:00:00", 5)], NOW);
    expect(y.days).toBe(4);
    expect(y.longest).toBe(3);
  });
  it("20 000 entries in under 300 ms", () => {
    const log: Interval[] = [];
    for (let i = 0; i < 20_000; i++) log.push({ start: NOW - i * 2.2 * 3_600_000, end: NOW - i * 2.2 * 3_600_000 + 10 * MIN, tool: i % 3 ? "test.b" : "test.other" });
    const t0 = performance.now();
    yearCells(log, NOW);
    periodTotals(log, NOW);
    streak(log, NOW);
    weekByTool(log, NOW);
    expect(performance.now() - t0).toBeLessThan(300);
  });
});

describe("week and colours", () => {
  it("the last 7 days up to today, per tool", () => {
    const w = weekByTool([entry("2026-12-03T09:00:00", 24), entry("2026-12-03T10:00:00", 6, "test.other"), entry("2026-12-02T09:00:00", 10, "shell"), entry("2026-11-20T09:00:00", 10)], NOW);
    expect(w).toHaveLength(7);
    expect(w[6]).toEqual({ from: dayStart(NOW), byTool: { test: 30 * MIN } });
    expect(w[5].byTool).toEqual({ shell: 10 * MIN });
    expect(w.slice(0, 5).every((d) => Object.keys(d.byTool).length === 0)).toBe(true);
  });
  it("unknown tool key", () => {
    const tools = [testTool()];
    expect(toolColor(tools, "test")).toBe("var(--tool-1)");
    expect(toolColor(tools, "test.b")).toBe("var(--tool-1)");
    expect(toolColor(tools, "shell")).toBe("var(--tool-other)");
    expect(toolColor(tools, "bends.hold")).toBe("var(--tool-other)");
    // six tool colours: a seventh tool shares the neutral one instead of an undefined variable
    const seven = [..."abcdefg"].map((id) => ({ ...testTool(), id }));
    expect([toolColor(seven, "f"), toolColor(seven, "g")]).toEqual(["var(--tool-6)", "var(--tool-other)"]);
    expect(weekByTool([entry("2026-12-03T09:00:00", 5, "bends.hold")], NOW)[6].byTool).toEqual({ bends: 5 * MIN });
  });

  it("an absurd entry (an import centuries off) is cut to the needed days", () => {
    const absurd: Interval = { start: -8e15, end: 9e12, tool: "test.b" };
    const t0 = performance.now();
    const y = yearCells([absurd], NOW);
    const n = streak([absurd], NOW);
    expect(performance.now() - t0).toBeLessThan(1000); // guards against minutes-long loops, not a benchmark
    expect(y.weeks[52][3].level).toBe(4);
    expect(n).toBeGreaterThan(365);
  });

  it("13 weeks, paged back by whole windows", () => {
    const now = yearCells([], NOW, { weeks: 13 });
    expect(now.weeks).toHaveLength(13);
    expect(now.weeks[12][3].day).toBe(dayStart(NOW));
    const back = yearCells([entry("2026-08-20T09:00:00", 20)], NOW, { weeks: 13, back: 1 });
    expect(back.weeks[12][6].day).toBe(prevDayOf(now.weeks[0][0].day)); // ends the Sunday before the newer window
    expect(back.weeks.flat().every((c) => !c.future)).toBe(true);
    expect(back.days).toBe(1);
  });
});
