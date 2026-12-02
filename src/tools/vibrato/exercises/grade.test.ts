import { describe, expect, it } from "vitest";
import { run } from "../../../shared/measure/cases";
import { midiToHz } from "../../../shared/measure/notes";
import * as S from "../../../shared/measure/test-signals";
import { windowSamplesFor } from "../../../shared/measure/tracker";
import { EXERCISES } from "./config";
import { expandPlan, grade, gradeAttempt, itemMidi, lowestHz, mainIssue, passCount, type Exercise } from "./grade";

const SR = 48000;

/** Renders an attempt: each slot's note as a fresh KS pluck at the slot start (+ latency), contour per slot. */
function render(ex: Exercise, cents: (slot: number, t: number) => number, latency = 0.03) {
  const plan = expandPlan(ex, 0.5);
  const x = new Float32Array(Math.ceil((plan.end + 1) * SR));
  plan.slots.forEach((s, i) => {
    const len = s.end - s.start - (s.restAfter !== null ? 0 : 0.02);
    const f0 = midiToHz(itemMidi(s.item));
    const note = S.ks({ sr: SR, dur: len, f0, cents: (t) => cents(i, t), seed: 30 + i, g: 0.9999 });
    const o = Math.round((s.start + latency) * SR);
    for (let k = 0; k < note.length && o + k < x.length; k++) x[o + k] = note[k]; // a new pluck replaces the old string
  });
  const { signal, noiseRms } = S.addNoise(x, -40, 9, 0.05);
  const ws = windowSamplesFor(SR, lowestHz(ex));
  const r = run(signal, SR, { floorSig: S.noise(SR, 2, noiseRms, 10), windowSamples: ws });
  return { plan, notes: r.notes, ctx: { a4: 440, latencySec: latency, windowSec: ws / SR, nearMissMargin: 0.25 } };
}

describe("config", () => {
  it("every target carries a source and every exercise has notes", () => {
    const missing: string[] = [];
    for (const [id, ex] of Object.entries(EXERCISES)) {
      if (!ex.bpm.source) missing.push(`${id}.bpm`);
      const walk = (t: object | undefined, p: string) => Object.entries(t ?? {}).forEach(([k, v]) => !v?.source && missing.push(`${p}.${k}`));
      walk(ex.targets, id);
      ex.segments.forEach((s) => s.items.forEach((it) => walk(it.targets, `${id}.item`)));
      ex.groupTargets?.forEach((g) => !g.source && missing.push(`${id}.${g.kind}`));
      if (!expandPlan(ex, 0).slots.length) missing.push(`${id}: no notes`);
    }
    expect(missing).toEqual([]);
  });
});

describe("grading", () => {
  it("near miss: outside by at most 25 % of the range width", () => {
    expect(grade(50, { min: 30, max: 70 }).status).toBe("pass");
    expect(grade(80, { min: 30, max: 70 }).status).toBe("near");
    expect(grade(81, { min: 30, max: 70 }).status).toBe("miss");
    expect(grade(0.24, { max: 0.2 }).status).toBe("near");
    expect(grade("above", { value: "above" }).status).toBe("pass");
  });

  it("counts passes in a row or in total", () => {
    const a = [{ pass: true }, { pass: false }, { pass: true }, { pass: true }];
    expect(passCount(a, true)).toBe(2);
    expect(passCount(a, false)).toBe(3);
  });

  it("wrist_pivot: four even notes plucked back to back pass", () => {
    const ex = EXERCISES.wrist_pivot, vib = S.vib(5, 50);
    const { plan, notes, ctx } = render(ex, (_, t) => vib(t));
    const g = gradeAttempt(ex, plan, notes, ctx);
    const failed = g.results.flatMap((r) => r.checks.filter((c) => c.status !== "pass").map((c) => `${r.slot}:${c.key}=${String(c.value)}`));
    expect(failed).toEqual([]);
    expect(g.pass).toBe(true);
  });

  it("wrist_pivot: troughs 25 c sharp fail, and the trough is the main issue", () => {
    const ex = EXERCISES.wrist_pivot, vib = S.vib(5, 50, 25);
    const { plan, notes, ctx } = render(ex, (_, t) => vib(t));
    const g = gradeAttempt(ex, plan, notes, ctx);
    expect(g.pass).toBe(false);
    expect(mainIssue(g.results[0].checks)?.key).toMatch(/troughCents|centerMode/);
  });

  it("bend_release: reach, hold below the target, landing on beat 3", () => {
    const ex = EXERCISES.bend_release;
    // rise to +200 c in 150 ms, vibrato 5 Hz down to −35 c below the target until beat 3, fall 100 ms, land
    const spb = 1, rel = 2 * spb;
    const cents = (_: number, t: number) =>
      t < 0.15 ? (200 * t) / 0.15 : t < rel - 0.1 ? 200 - 17.5 * (1 - Math.cos(2 * Math.PI * 5 * (t - 0.15))) : t < rel ? 200 - ((t - (rel - 0.1)) / 0.1) * 200 : 0;
    const { plan, notes, ctx } = render(ex, cents);
    const g = gradeAttempt(ex, plan, notes, ctx);
    const failed = g.results.flatMap((r) => r.checks.filter((c) => c.status !== "pass").map((c) => `${c.key}=${String(c.value)}`));
    expect(failed).toEqual([]);
    expect(Math.abs(g.results[0].landingBeatMs!)).toBeLessThan(60);
  });

  it("tempo_width: faster and wider passes, the reverse fails", () => {
    const ex = EXERCISES.tempo_width;
    const plan = expandPlan(ex, 0.5);
    const up = (i: number, t: number) => S.vib([4, 4, 5, 5, 6, 6][i], [40, 40, 50, 50, 60, 60][i])(t);
    const down = (i: number, t: number) => S.vib([6, 6, 5, 5, 4, 4][i], 50)(t);
    expect(plan.slots.map((s) => s.bpm)).toEqual([60, 60, 90, 90, 120, 120]);
    const a = render(ex, up), b = render(ex, down);
    expect(gradeAttempt(ex, a.plan, a.notes, a.ctx).pass).toBe(true);
    expect(gradeAttempt(ex, b.plan, b.notes, b.ctx).pass).toBe(false);
  });

});
