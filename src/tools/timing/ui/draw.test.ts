import { describe, expect, it } from "vitest";
import { EXERCISES, planOf } from "../core/plan";
import { rasterSvg, rulerSvg } from "./draw";

const p3 = planOf(EXERCISES.p3, 80, 0);
const ref = { mean: -12, sd: 9 };
const dots = (svg: string, colour: string) => (svg.match(new RegExp(`<circle[^>]*r="3"[^>]*var\\(${colour}\\)`, "g")) ?? []).length;

describe("raster", () => {
  it("pause dots only when revealed", () => {
    const offs = p3.beats.map(() => -12);
    const rests = p3.beats.filter((b) => !b.click).length;
    expect(dots(rasterSvg({ width: 900, plan: p3, offs, ref, reveal: false }), "--accent")).toBe(0);
    expect(dots(rasterSvg({ width: 900, plan: p3, offs, ref, reveal: false }), "--text2")).toBe(p3.beats.length - rests);
    expect(dots(rasterSvg({ width: 900, plan: p3, offs, ref, reveal: true }), "--accent")).toBe(rests);
  });

  it("a re-entry ring is ok inside 30 ms, bad outside, with its signed value", () => {
    const offs = p3.beats.map(() => -12);
    const svg = rasterSvg({ width: 900, plan: p3, offs, ref, reveal: true, reentries: [{ i: 24, v: -29 }, { i: 48, v: 31 }, { i: 72, v: null }] });
    expect(svg).toMatch(/r="7"[^>]*var\(--ok\)/);
    expect(svg).toMatch(/r="7"[^>]*var\(--bad\)/);
    expect(svg).toContain("−29");
    expect(svg).toContain("+31");
  });

  it("values beyond ±80 sit on the edge", () => {
    const a = rasterSvg({ width: 900, plan: p3, offs: p3.beats.map(() => 300), ref, reveal: true });
    const b = rasterSvg({ width: 900, plan: p3, offs: p3.beats.map(() => 80), ref, reveal: true });
    const cy = (s: string) => s.match(/<circle[^>]*cy="([\d.]+)"/)![1];
    expect(cy(a)).toBe(cy(b));
  });
});

describe("ruler", () => {
  it("one tick per stroke and the headline", () => {
    const svg = rulerSvg({ width: 900, offs: [-12, -20, null, -4], ref });
    expect((svg.match(/data-tick/g) ?? []).length).toBe(3);
    expect(svg).toContain("12 ms früh");
    expect(svg).toContain("±9 ms");
  });
});
