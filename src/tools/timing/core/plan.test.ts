import { describe, expect, it } from "vitest";
import { EXERCISES, planOf } from "./plan";

describe("exercise plans", () => {
  it("p3 is count-in, (2 click, 4 rest) × 3, then 2 click", () => {
    const p = planOf(EXERCISES.p3, 80, 0);
    expect(p.countIn).toHaveLength(4);
    expect(p.beats).toHaveLength(80);
    const C = "click", R = "rest";
    expect(p.bars).toEqual(["in", ...[0, 1, 2].flatMap(() => [C, C, R, R, R, R]), C, C]);
    expect(p.spb).toBe(750);
    expect(p.beats[0].t).toBe(3000);
    expect(p.beats[8]).toMatchObject({ i: 8, bar: 3, k: 0, click: false, t: 9000 });
  });

  it("grund is count-in and 8 click bars", () => {
    const p = planOf(EXERCISES.grund, 120, 100);
    expect(p.beats).toHaveLength(32);
    expect(p.beats.every((b) => b.click)).toBe(true);
    expect(p.countIn[0].t).toBe(100);
  });

  it("p5 ends with one click bar after sixteen rests", () => {
    const p = planOf(EXERCISES.p5, 80, 0);
    expect(p.bars).toEqual(["in", "click", ...Array(16).fill("rest"), "click"]);
  });
});
