// The example curve on each exercise page claims to pass. This plays every example through the real tracker and
// grading, so an edited target cannot leave a wrong example behind. Also: every configured target has a sentence.
import { describe, expect, it } from "vitest";
import { run } from "../../../shared/measure/cases";
import { midiToHz } from "../../../shared/measure/notes";
import * as S from "../../../shared/measure/test-signals";
import { windowSamplesFor } from "../../../shared/measure/tracker";
import { EXERCISES } from "../exercises/config";
import { expandPlan, gradeAttempt, itemMidi, lowestHz, type Targets } from "../exercises/grade";
import { exampleCents, sentence, steps, zonesFor } from "./explain";

const SR = 48000;

describe("example curves pass their own exercise", () => {
  for (const [id, ex] of Object.entries(EXERCISES)) {
    it(id, () => {
      const plan = expandPlan(ex, 0.5);
      const x = new Float32Array(Math.ceil((plan.end + 1) * SR));
      plan.slots.forEach((sl, i) => {
        const f = exampleCents(ex, sl), on = 0.05, dur = sl.end - sl.start;
        let len = 0;
        while (len < dur && !Number.isNaN(f(on + len + 0.001)) ) len += 0.005;
        const note = S.ks({ sr: SR, dur: len, f0: midiToHz(itemMidi(sl.item)), cents: (t) => f(on + t) || 0, seed: 40 + i, g: 0.99995 });
        x.set(note.subarray(0, Math.min(note.length, x.length - Math.round((sl.start + on) * SR))), Math.round((sl.start + on) * SR));
      });
      const { signal, noiseRms } = S.addNoise(x, -60, 9, 0.05); // the example is under test here, not the noise
      const ws = windowSamplesFor(SR, lowestHz(ex));
      const r = run(signal, SR, { floorSig: S.noise(SR, 2, noiseRms, 10), windowSamples: ws });
      const g = gradeAttempt(ex, plan, r.notes, { a4: 440, latencySec: 0, windowSec: ws / SR, nearMissMargin: 0.25 });
      const failed = [...g.results.flatMap((res) => res.checks.filter((c) => c.status !== "pass").map((c) => `note ${res.slot + 1} ${c.key}=${JSON.stringify(c.value)}`)), ...g.attemptChecks.filter((c) => c.status !== "pass").map((c) => c.key)];
      expect(failed).toEqual([]);
    }, 30_000);
  }
});

describe("plain language", () => {
  it("every target of every exercise has a sentence, and every note has a step and zones", () => {
    const missing: string[] = [];
    for (const [id, ex] of Object.entries(EXERCISES)) {
      for (const seg of ex.segments)
        for (const it of seg.items) {
          if (it.rest) continue;
          const t: Targets = { ...ex.targets, ...it.targets };
          for (const [k, tg] of Object.entries(t) as [keyof Targets, NonNullable<Targets[keyof Targets]>][]) {
            if (k !== "centerTolCents" && !sentence(k, tg, it, ex.bpm.default)) missing.push(`${id}.${k}`);
          }
          if (!zonesFor(ex, it).length) missing.push(`${id}: no zones`);
        }
      if (steps(ex).length < 2) missing.push(`${id}: no steps`);
    }
    expect(missing).toEqual([]);
  });
});
