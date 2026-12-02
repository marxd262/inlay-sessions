import { describe, expect, it } from "vitest";
import type { StoredAttempt } from "../data";
import { EXERCISES } from "./config";
import { trendSeries } from "./trend";

const att = (ts: number, widths: number[]): StoredAttempt => ({
  ts, ex: "x", bpm: 70, pass: false, issue: null,
  notes: widths.map((w, slot) => ({ slot, note: "A4", found: true, values: { widthCents: w, rateNearMedian: 2 }, failed: [] })),
});

describe("trend series", () => {
  it("one series per value; medians over the notes of each run; status against the target", () => {
    const ex = EXERCISES.wrist_pivot;
    const s = trendSeries(ex, [att(1, [40, 50, 60, 90]), att(2, [80, 85, 90, 95])], 0.25);
    const width = s.find((x) => x.key === "widthCents")!;
    expect(width.item).toBeNull();
    expect(width.points.map((p) => p.value)).toEqual([55, 87.5]);
    expect(width.points.map((p) => p.status)).toEqual(["pass", "miss"]);
    expect(s.some((x) => x.key === "centerMode")).toBe(false);
  });
  it("notes with different targets get their own series (three widths)", () => {
    const s = trendSeries(EXERCISES.three_widths, [att(1, [25, 55, 100])], 0.25).filter((x) => x.key === "widthCents");
    expect(s).toHaveLength(3);
    expect(s.map((x) => x.points[0].value)).toEqual([25, 55, 100]);
    expect(s.every((x) => x.points[0].status === "pass")).toBe(true);
  });
});
